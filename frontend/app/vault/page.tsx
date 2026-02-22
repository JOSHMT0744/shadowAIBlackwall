"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

const VaultRedirect = () => {
  const router = useRouter();
  useEffect(() => {
    router.replace("/menu");
  }, [router]);
  return null;
};

export default VaultRedirect;
