import React, { useState, useEffect } from "react";
import {
  X,
  User,
  Mail,
  Phone,
  Save,
  AlertCircle,
  CheckCircle,
  Loader2,
  Eye,
  EyeOff,
  UserPlus,
  Edit,
} from "lucide-react";
import {
  User as UserType,
  CreateUserDto,
  UpdateUserDto,
} from "../../types/user";
import { UsersService } from "../../services/users/users.service";
import { CreateResponse } from "../../services/base/api-types";
import { getApiErrorMessage } from "@/app/services/base/api-http-error";

interface UserFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  user?: UserType | null; // Optional for create mode
  onUserSaved: (user: UserType) => void;
  mode: "create" | "edit";
}

export default function UserFormModal({
  isOpen,
  onClose,
  user,
  onUserSaved,
  mode,
}: UserFormModalProps) {
  const [formData, setFormData] = useState<CreateUserDto & { isActive?: boolean }>({
    email: "",
    firstName: "",
    lastName: "",
    phone: "",
    password: "",
    isActive: true,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const usersService = new UsersService();
  const isCreateMode = mode === "create";

  // Reset form when modal opens/closes or user changes
  useEffect(() => {
    if (isOpen) {
      if (isCreateMode) {
        // Create mode - empty form
        setFormData({
          email: "",
          firstName: "",
          lastName: "",
          phone: "",
          password: "",
          isActive: true,
        });
      } else if (user) {
        // Edit mode - pre-fill with user data
        setFormData({
          email: user.email || "",
          firstName: user.firstName || "",
          lastName: user.lastName || "",
          phone: user.phone || "",
          password: "", // Don't pre-fill password
          isActive: user.isActive,
        });
      }
      setError(null);
      setSuccess(false);
      setShowPassword(false);
    }
  }, [isOpen, user, isCreateMode]);

  // Handle escape key
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };

    if (isOpen) {
      document.addEventListener("keydown", handleEscape);
      document.body.style.overflow = "hidden";
    }

    return () => {
      document.removeEventListener("keydown", handleEscape);
      document.body.style.overflow = "unset";
    };
  }, [isOpen, onClose]);

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) => {
    const { name, value, type } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]:
        type === "checkbox" ? (e.target as HTMLInputElement).checked : value,
    }));
  };

  const validateForm = (): string | null => {
    if (!formData.email.trim()) {
      return "Email is required";
    }
    if (!formData.firstName.trim()) {
      return "First name is required";
    }
    if (!formData.lastName.trim()) {
      return "Last name is required";
    }

    // Password validation only for create mode
    if (isCreateMode) {
      if (!formData.password.trim()) {
        return "Password is required";
      }
      if (formData.password.length < 6) {
        return "Password must be at least 6 characters long";
      }
    }

    if (formData.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      return "Please enter a valid email address";
    }
    if (formData.phone && !/^\+?[\d\s\-\(\)]{10,}$/.test(formData.phone)) {
      return "Please enter a valid phone number";
    }
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    if (!isCreateMode && !user) {
      setError("No user selected for editing");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      if (isCreateMode) {
        // Create new user (exclude isActive from CreateUserDto)
        const { isActive, ...createData } = formData;
        const response = await usersService.createUser(createData);
        // Handle union type: response is either CreateResponse or User
        if ("email" in response && "firstName" in response) {
          // It's a User
          onUserSaved(response);
          setSuccess(true);
          setTimeout(() => {
            onClose();
            setSuccess(false);
          }, 1500);
        } else {
          // It's a CreateResponse, refetch the created entity
          const createResponse = response as CreateResponse;
          const savedUser = await usersService.getUser(createResponse.id);
          onUserSaved(savedUser);
          setSuccess(true);
          setTimeout(() => {
            onClose();
            setSuccess(false);
          }, 1500);
        }
      } else {
        // Update existing user
        const updateData: UpdateUserDto = {
          email: formData.email,
          firstName: formData.firstName,
          lastName: formData.lastName,
          phone: formData.phone,
          isActive: formData.isActive,
        };
        const response = await usersService.updateUser(user!.id, updateData);
        // Handle union type: response is either UpdateResponse or User
        if ("email" in response && "firstName" in response) {
          // It's a User
          onUserSaved(response);
          setSuccess(true);
          setTimeout(() => {
            onClose();
            setSuccess(false);
          }, 1500);
        } else {
          // It's an UpdateResponse, refetch the updated entity
          const savedUser = await usersService.getUser(user!.id);
          onUserSaved(savedUser);
          setSuccess(true);
          setTimeout(() => {
            onClose();
            setSuccess(false);
          }, 1500);
        }
      }
    } catch (err) {
      console.error(
        `Error ${isCreateMode ? "creating" : "updating"} user:`,
        err
      );
      setError(
        getApiErrorMessage(
          err,
          `Failed to ${isCreateMode ? "create" : "update"} user. Please try again.`
        )
      );
    } finally {
      setLoading(false);
    }
  };

  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4"
      onClick={handleBackdropClick}
    >
      <div className="bg-white rounded-lg shadow-xl max-w-md w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <div className="flex items-center">
            {isCreateMode ? (
              <UserPlus className="h-6 w-6 text-green-600 mr-2" />
            ) : (
              <Edit className="h-6 w-6 text-blue-600 mr-2" />
            )}
            <h2 className="text-xl font-semibold text-gray-900">
              {isCreateMode ? "Add New User" : "Edit User"}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors"
            disabled={loading}
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* Success Message */}
          {success && (
            <div className="bg-green-50 border border-green-200 rounded-lg p-4">
              <div className="flex items-center">
                <CheckCircle className="h-5 w-5 text-green-500 mr-2" />
                <span className="text-sm font-medium text-green-800">
                  User {isCreateMode ? "created" : "updated"} successfully!
                </span>
              </div>
            </div>
          )}

          {/* Error Message */}
          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4">
              <div className="flex items-center">
                <AlertCircle className="h-5 w-5 text-red-500 mr-2" />
                <span className="text-sm font-medium text-red-800">
                  {error}
                </span>
              </div>
            </div>
          )}

          {/* Email */}
          <div>
            <label
              htmlFor="email"
              className="block text-sm font-medium text-gray-700 mb-1"
            >
              Email Address *
            </label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-gray-400" />
              <input
                type="email"
                id="email"
                name="email"
                value={formData.email}
                onChange={handleInputChange}
                className={`w-full pl-10 pr-4 py-2 border border-gray-300 rounded-md focus:ring-2 focus:border-blue-500 ${
                  isCreateMode ? "focus:ring-green-500" : "focus:ring-blue-500"
                }`}
                placeholder="user@example.com"
                required
              />
            </div>
          </div>

          {/* First Name */}
          <div>
            <label
              htmlFor="firstName"
              className="block text-sm font-medium text-gray-700 mb-1"
            >
              First Name *
            </label>
            <input
              type="text"
              id="firstName"
              name="firstName"
              value={formData.firstName}
              onChange={handleInputChange}
              className={`w-full px-4 py-2 border border-gray-300 rounded-md focus:ring-2 focus:border-blue-500 ${
                isCreateMode ? "focus:ring-green-500" : "focus:ring-blue-500"
              }`}
              placeholder="John"
              required
            />
          </div>

          {/* Last Name */}
          <div>
            <label
              htmlFor="lastName"
              className="block text-sm font-medium text-gray-700 mb-1"
            >
              Last Name *
            </label>
            <input
              type="text"
              id="lastName"
              name="lastName"
              value={formData.lastName}
              onChange={handleInputChange}
              className={`w-full px-4 py-2 border border-gray-300 rounded-md focus:ring-2 focus:border-blue-500 ${
                isCreateMode ? "focus:ring-green-500" : "focus:ring-blue-500"
              }`}
              placeholder="Doe"
              required
            />
          </div>

          {/* Phone */}
          <div>
            <label
              htmlFor="phone"
              className="block text-sm font-medium text-gray-700 mb-1"
            >
              Phone Number
            </label>
            <div className="relative">
              <Phone className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-gray-400" />
              <input
                type="tel"
                id="phone"
                name="phone"
                value={formData.phone}
                onChange={handleInputChange}
                className={`w-full pl-10 pr-4 py-2 border border-gray-300 rounded-md focus:ring-2 focus:border-blue-500 ${
                  isCreateMode ? "focus:ring-green-500" : "focus:ring-blue-500"
                }`}
                placeholder="+1 (555) 123-4567"
              />
            </div>
          </div>

          {/* Password - Only show in create mode */}
          {isCreateMode && (
            <div>
              <label
                htmlFor="password"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Password *
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  id="password"
                  name="password"
                  value={formData.password}
                  onChange={handleInputChange}
                  className="w-full px-4 py-2 pr-10 border border-gray-300 rounded-md focus:ring-2 focus:ring-green-500 focus:border-green-500"
                  placeholder="Enter password"
                  required
                  minLength={6}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showPassword ? (
                    <EyeOff className="h-5 w-5" />
                  ) : (
                    <Eye className="h-5 w-5" />
                  )}
                </button>
              </div>
              <p className="text-xs text-gray-500 mt-1">
                Password must be at least 6 characters long
              </p>
            </div>
          )}

          {/* Status */}
          <div>
            <label
              htmlFor="isActive"
              className="block text-sm font-medium text-gray-700 mb-1"
            >
              Status
            </label>
            <select
              id="isActive"
              name="isActive"
              value={formData.isActive ? "active" : "inactive"}
              onChange={(e) =>
                setFormData((prev) => ({
                  ...prev,
                  isActive: e.target.value === "active",
                }))
              }
              className={`w-full px-4 py-2 border border-gray-300 rounded-md focus:ring-2 focus:border-blue-500 ${
                isCreateMode ? "focus:ring-green-500" : "focus:ring-blue-500"
              }`}
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>

          {/* Actions */}
          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 transition-colors disabled:opacity-50"
              disabled={loading}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className={`flex-1 inline-flex items-center justify-center px-4 py-2 text-white rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                isCreateMode
                  ? "bg-green-600 hover:bg-green-700"
                  : "bg-primary-600 hover:bg-primary-700"
              }`}
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  {isCreateMode ? "Creating..." : "Updating..."}
                </>
              ) : (
                <>
                  <Save className="h-4 w-4 mr-2" />
                  {isCreateMode ? "Create User" : "Update User"}
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
