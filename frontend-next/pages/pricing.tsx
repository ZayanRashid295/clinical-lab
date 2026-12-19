import type { NextPage } from "next";
import Head from "next/head";
import PricingPage from "../src/app/components/Billing/PricingPage";

const Page: NextPage = () => (
  <>
    <Head>
      <title>Pricing - MedPrepAI</title>
    </Head>
    <PricingPage />
  </>
);
export default Page;
