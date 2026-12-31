import { BaseApiService } from "../../app/services/base/base-api.service";
import { UIConfigService } from "../../app/config/ui.config";
import { applyServerPrefs, unsavedPatchBody } from "../utils/ui-preferences-sync";

/** Sent when the signed-in user changed their own details. */
export const USER_CHANGED_EVENT = "uscorly:user-changed";

export class AuthService extends BaseApiService {
  async login(email: string, password: string): Promise<any> {
    const url = `${this.baseURL}/auth/login`;
    const config: RequestInit = {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email, password }),
    };

    return new Promise(async (resolve, reject) => {
      try {
        const response = await fetch(url, config);

        let responseData;
        try {
          responseData = await response.json();
        } catch (parseError) {
          responseData = {};
        }

        if (!response.ok) {
          // For authentication endpoints, we want to handle 401 errors gracefully
          // and return the error message from the backend
          console.error(
            `Login failed with status ${response.status}:`,
            responseData
          );

          const errorMessage =
            responseData.message || `Authentication failed: ${response.status}`;
          reject(new Error(errorMessage));
          return;
        }


        // Store auth token in localStorage
        if (responseData.access_token) {
          localStorage.setItem("authToken", responseData.access_token);
        }

        // Fetch complete user profile with roles and permissions
        try {
          const profileResponse = await this.getProfile();

          // Extract roles and permissions from JWT token if available
          let jwtRoles: string[] = [];
          let jwtPermissions: string[] = [];
          
          if (responseData.access_token) {
            try {
              const { decodeJWT } = await import("../utils/jwt-decoder");
              const decoded = decodeJWT(responseData.access_token);
              jwtRoles = decoded?.roles || [];
              jwtPermissions = decoded?.permissions || [];
            } catch (jwtError) {
              console.warn("Could not decode JWT:", jwtError);
            }
          }

          // Transform roles to simple array format
          const rolesFromProfile = profileResponse.roles
            ?.map((userRole: any) => 
              typeof userRole === 'string' ? userRole : userRole.role?.name || userRole.name
            )
            .filter(Boolean) || [];

          // Combine JWT roles with profile roles (JWT takes precedence)
          const allRoles = jwtRoles.length > 0 ? jwtRoles : rolesFromProfile;

          // Extract permissions from profile
          const permissionsFromProfile = profileResponse.permissions
            ?.map((userPerm: any) =>
              typeof userPerm === 'string' ? userPerm : userPerm.permission?.name || userPerm.name
            )
            .filter(Boolean) || [];

          // Combine JWT permissions with profile permissions (JWT takes precedence)
          const allPermissions = jwtPermissions.length > 0 ? jwtPermissions : permissionsFromProfile;

          const userWithAccess = {
            ...profileResponse,
            roles: allRoles,
            permissions: allPermissions,
          };

          localStorage.setItem("userData", JSON.stringify(userWithAccess));
          try {
            UIConfigService.getInstance().setAccount(profileResponse.id);
            const us = profileResponse.userSettings;
            applyServerPrefs(
              us && {
                uiTheme: us.uiTheme,
                uiColorScheme: us.uiColorScheme,
                uiMenuLayout: us.uiMenuLayout,
                uiMenuStyle: us.uiMenuStyle,
                uiFontSize: us.uiFontSize,
                uiTypographyPreset: us.uiTypographyPreset,
              }
            );
          } catch {
            /* ignore UI hydrate errors */
          }
          resolve({ ...responseData, user: userWithAccess });
        } catch (profileError) {
          console.error("Failed to fetch user profile:", profileError);
          // Fallback to basic user data with JWT roles/permissions if available
          let userData = responseData.user || {};
          
          if (responseData.access_token) {
            try {
              const { decodeJWT } = await import("../utils/jwt-decoder");
              const decoded = decodeJWT(responseData.access_token);
              userData = {
                ...userData,
                roles: decoded?.roles || [],
                permissions: decoded?.permissions || [],
              };
            } catch (jwtError) {
              // Ignore JWT decode errors
            }
          }
          
          localStorage.setItem("userData", JSON.stringify(userData));
          resolve({ ...responseData, user: userData });
        }
      } catch (error) {
        console.error("Login request failed:", error);
        // If it's a network error (like connection refused), provide a more helpful message
        if (error instanceof TypeError && error.message.includes("fetch")) {
          reject(
            new Error(
              "We couldn't reach the server. Check your connection and try again."
            )
          );
        } else {
          reject(error);
        }
      }
    });
  }

  /**
   * Create a new user via POST /auth/register (persists to DB).
   * Does not set session — call login() after success if you need a token.
   */
  async register(userData: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
    phone?: string;
  }): Promise<any> {
    const url = `${this.baseURL}/auth/register`;
    const body = {
      email: userData.email.trim(),
      password: userData.password,
      firstName: userData.firstName.trim(),
      lastName: userData.lastName.trim(),
      ...(userData.phone?.trim() ? { phone: userData.phone.trim() } : {}),
    };

    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    let responseData: Record<string, unknown> = {};
    try {
      responseData = await response.json();
    } catch {
      responseData = {};
    }

    if (!response.ok) {
      const raw = responseData.message;
      const message = Array.isArray(raw)
        ? raw.join(". ")
        : typeof raw === "string"
          ? raw
          : `Registration failed (${response.status})`;
      throw new Error(message);
    }

    return responseData;
  }

  /** Register then sign in (same as login() side effects: token + userData in localStorage). */
  async registerAndSignIn(userData: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
    phone?: string;
  }): Promise<any> {
    await this.register(userData);
    return this.login(userData.email, userData.password);
  }

  async getProfile(): Promise<any> {
    return this.get("/auth/profile");
  }

  async getUiPreferences(): Promise<Record<string, unknown>> {
    return this.get("/auth/profile/ui-preferences");
  }

  /** Saves the settings changed on this device to the account. */
  async saveUiPreferences(): Promise<void> {
    const service = UIConfigService.getInstance();
    const sent = service.getConfig();
    if (!sent.unsaved?.length) return;
    await this.patch("/auth/profile/ui-preferences", unsavedPatchBody(sent));
    if (service.getConfig().accountId === sent.accountId) service.markSaved(sent);
  }

  /** Changes the colour of the site for everyone except admins. Admins only. */
  async saveSiteColor(colorScheme: string): Promise<void> {
    await this.put("/site-settings/appearance", { colorScheme });
  }

  /** Whether the server can send e-mails, so "Forgot password" can work. */
  async canEmailLinks(): Promise<boolean> {
    return Boolean((await this.get("/auth/options")).emailLinks);
  }

  /** The answer is the same whether or not the address has an account. */
  async forgotPassword(email: string): Promise<void> {
    await this.post("/auth/forgot-password", { email });
  }

  /** Changes the password with the link from the e-mail and ends the sign-in on this device. */
  async resetPassword(token: string, newPassword: string): Promise<string> {
    const { email } = await this.post("/auth/reset-password", { token, newPassword });
    localStorage.removeItem("authToken");
    localStorage.removeItem("userData");
    return email;
  }

  async confirmEmail(token: string): Promise<string> {
    return (await this.post("/auth/confirm-email", { token })).email;
  }

  async resendConfirmation(): Promise<void> {
    await this.post("/auth/resend-confirmation");
  }

  /** The address the user still has to confirm, or null. Asks the server and remembers the answer. */
  async loadUnconfirmedEmail(): Promise<string | null> {
    const { email, emailVerifiedAt, emailConfirmSentAt } = await this.getProfile();
    const current = this.getCurrentUser();
    if (current) {
      const { name: _name, ...rest } = current;
      localStorage.setItem("userData", JSON.stringify({ ...rest, emailVerifiedAt, emailConfirmSentAt }));
    }
    return emailConfirmSentAt && !emailVerifiedAt ? email : null;
  }

  /** Changes the own password. Other devices are signed out; this one gets a new token. */
  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    const { access_token } = await this.post("/auth/change-password", {
      currentPassword,
      newPassword,
    });
    localStorage.setItem("authToken", access_token);
  }

  /**
   * PATCH /auth/profile — updates firstName, lastName, email, phone for the current user.
   * Persists merged fields into localStorage `userData` for immediate UI refresh.
   */
  async updateProfile(patch: {
    firstName?: string;
    lastName?: string;
    email?: string;
    /** Needed with a new e-mail address. */
    currentPassword?: string;
    phone?: string | null;
  }): Promise<any> {
    const updated = await this.patch("/auth/profile", patch);
    const { name: _old, ...current } = this.getCurrentUser() ?? {};
    localStorage.setItem("userData", JSON.stringify({ ...current, ...updated }));
    window.dispatchEvent(new Event(USER_CHANGED_EVENT));
    return updated;
  }

  async logout(): Promise<any> {
    // A setting changed just before signing out still goes to the account.
    await this.saveUiPreferences().catch(() => undefined);
    try {
      // Make logout API call first (while we still have the token)
      const result = await this.post("/auth/logout");

      // Clear localStorage data after successful API call
      localStorage.removeItem("authToken");
      localStorage.removeItem("userData");

      return result;
    } catch (error) {
      // Even if the API call fails, clear localStorage data
      localStorage.removeItem("authToken");
      localStorage.removeItem("userData");

      // Don't throw the error - logout should always succeed locally
      console.warn(
        "Logout API call failed, but local logout completed:",
        error
      );
      return { success: true, message: "Logged out locally" };
    } finally {
      // The next person on this device starts with the standard look.
      UIConfigService.getInstance().resetConfig();
    }
  }

  isAuthenticated(): boolean {
    if (typeof window === "undefined") {
      return false;
    }
    const token = localStorage.getItem("authToken");
    return !!token;
  }

  getCurrentUser(): any {
    if (typeof window === "undefined") {
      return null;
    }
    const userData = localStorage.getItem("userData");
    if (userData) {
      try {
        const user = JSON.parse(userData);
        // The server keeps first and last name; menus and greetings show the full name.
        const name = [user?.firstName, user?.lastName].filter(Boolean).join(" ").trim();
        return name ? { ...user, name } : user;
      } catch (error) {
        console.error("Failed to parse user data from localStorage:", error);
        return null;
      }
    }
    return null;
  }
}

export const authService = new AuthService();
