import { useToast } from "./use-toast";
import { CheckCircle2, AlertCircle, Info } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";

export function Toaster() {
  const { toast } = useToast();

  return (
    <div className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2 w-full max-w-sm">
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.2 } }}
            className={`
              p-4 rounded-lg shadow-xl border backdrop-blur-md flex items-start gap-3
              ${toast.variant === 'destructive' ? 'bg-destructive/20 border-destructive/50 text-destructive-foreground' : 
                toast.variant === 'success' ? 'bg-success/20 border-success/50 text-success' : 
                'bg-card border-border text-foreground'}
            `}
          >
            <div className="mt-0.5">
              {toast.variant === 'success' && <CheckCircle2 className="w-5 h-5 text-success" />}
              {toast.variant === 'destructive' && <AlertCircle className="w-5 h-5 text-destructive" />}
              {(!toast.variant || toast.variant === 'default') && <Info className="w-5 h-5 text-primary" />}
            </div>
            <div className="flex-1">
              {toast.title && <h4 className="text-sm font-medium">{toast.title}</h4>}
              {toast.description && <p className="text-sm opacity-90 mt-1">{toast.description}</p>}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
