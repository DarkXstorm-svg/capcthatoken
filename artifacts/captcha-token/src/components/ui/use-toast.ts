// Simplified toast hook for the generator
import { useState, useEffect } from "react";

type ToastProps = {
  title?: string;
  description?: string;
  variant?: "default" | "destructive" | "success";
};

let memoryState: ToastProps | null = null;
let listeners: Array<(state: ToastProps | null) => void> = [];

export const toast = (props: ToastProps) => {
  memoryState = props;
  listeners.forEach((listener) => listener(memoryState));
  
  setTimeout(() => {
    memoryState = null;
    listeners.forEach((listener) => listener(memoryState));
  }, 3000);
};

export function useToast() {
  const [state, setState] = useState<ToastProps | null>(memoryState);

  useEffect(() => {
    listeners.push(setState);
    return () => {
      listeners = listeners.filter((l) => l !== setState);
    };
  }, []);

  return { toast: state, showToast: toast };
}
