import { Metadata } from "next";

import SetPassword from "@/app/components/auth/setup/SetPassword";

export const metadata: Metadata = {
  title: "Set your password",
};

const SetupPage = async ({ params }: { params: Promise<{ token: string }> }) => {
  const { token } = await params;

  return <SetPassword token={token} />;
};

export default SetupPage;
