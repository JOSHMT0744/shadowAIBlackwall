"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const VaultRedirect = () => {
  const router = useRouter();
  useEffect(() => {
    router.replace("/vault/synthetic");
  }, [router]);
  return null;
};

export default VaultRedirect;
