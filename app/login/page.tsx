import type { Metadata } from "next";

import { LoginScreen } from "@/app/login/login-screen";
import { LanguageProvider } from "@/components/language-provider";

export const metadata: Metadata = {
  title: "Owner Login",
  description: "Sign in to manage Jalebi Point.",
};

export default function LoginPage() {
  return (
    <LanguageProvider initialLanguage="en">
      <LoginScreen />
    </LanguageProvider>
  );
}
