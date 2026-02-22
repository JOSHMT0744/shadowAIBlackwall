"use client";

import React, { createContext, useContext, useState, useCallback } from "react";

interface BreadcrumbSegment {
  vaultId?: string;
  vaultName?: string;
  docName?: string;
}

interface BreadcrumbContextValue {
  segment: BreadcrumbSegment;
  setSegment: (s: BreadcrumbSegment) => void;
  action: React.ReactNode;
  setAction: (node: React.ReactNode) => void;
}

const BreadcrumbContext = createContext<BreadcrumbContextValue>({
  segment: {},
  setSegment: () => {},
  action: null,
  setAction: () => {},
});

export const useBreadcrumb = () => useContext(BreadcrumbContext);

export const BreadcrumbProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [segment, setSegmentState] = useState<BreadcrumbSegment>({});
  const [action, setActionState] = useState<React.ReactNode>(null);
  const setSegment = useCallback((s: BreadcrumbSegment) => setSegmentState(s), []);
  const setAction = useCallback((node: React.ReactNode) => setActionState(node), []);
  return (
    <BreadcrumbContext.Provider value={{ segment, setSegment, action, setAction }}>
      {children}
    </BreadcrumbContext.Provider>
  );
};
