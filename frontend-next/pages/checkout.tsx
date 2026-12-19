import type { NextPage } from "next";
import Head from "next/head";
import CheckoutPage from "../src/app/components/Billing/CheckoutPage";

const Page: NextPage = () => (
  <>
    <Head>
      <title>Checkout - MedPrepAI</title>
    </Head>
    <CheckoutPage />
  </>
);
export default Page;
