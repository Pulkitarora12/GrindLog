"use client";

import React, { useEffect } from "react";
import { createPortal } from "react-dom";

interface ModalShellProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  busy?: boolean;
  maxWidth?: string;
  children: React.ReactNode;
}

/** Popup frame shared by the log / edit / debt modals. */
export default function ModalShell({
  title,
  subtitle,
  onClose,
  busy = false,
  maxWidth = "max-w-2xl",
  children,
}: ModalShellProps) {
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", onKey);
    };
  }, [busy, onClose]);

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-start sm:items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fadeIn"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        className={`bg-white dark:bg-slate-900 border border-gray-200 dark:border-gray-800 rounded-sm shadow-xl w-full ${maxWidth} max-h-[92vh] flex flex-col`}
      >
        <div className="flex justify-between items-start border-b border-gray-100 dark:border-gray-800 p-5 pb-4">
          <div>
            <h3 className="font-serif text-lg font-bold text-gray-900 dark:text-gray-100">{title}</h3>
            {subtitle && (
              <p className="text-xs text-gray-500 dark:text-gray-400 font-serif italic">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 text-2xl leading-none cursor-pointer"
            aria-label="Close"
          >
            &times;
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body
  );
}
