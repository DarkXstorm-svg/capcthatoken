import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Fingerprint, Copy, Check, Terminal, Loader2, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useGenerateToken, getGetTokenHistoryQueryKey, getGetTokenStatsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/components/ui/use-toast";

export function TokenGenerator() {
  const [copied, setCopied] = useState(false);
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const generateMutation = useGenerateToken({
    mutation: {
      onSuccess: () => {
        // Invalidate related queries to refresh history and stats
        queryClient.invalidateQueries({ queryKey: getGetTokenHistoryQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetTokenStatsQueryKey() });
        showToast({
          title: "Token Generated",
          description: "A new secure CAPTCHA token has been issued.",
          variant: "success"
        });
      },
      onError: (error) => {
        showToast({
          title: "Generation Failed",
          description: error.message || "Could not generate token. Please try again.",
          variant: "destructive"
        });
      }
    }
  });

  const handleGenerate = () => {
    generateMutation.mutate({ data: { referer: window.location.origin } });
  };

  const handleCopy = () => {
    if (generateMutation.data?.token) {
      navigator.clipboard.writeText(generateMutation.data.token);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      showToast({
        title: "Copied to clipboard",
        description: "Token is ready to be pasted.",
      });
    }
  };

  const isPending = generateMutation.isPending;
  const result = generateMutation.data;

  return (
    <Card className="col-span-1 lg:col-span-2 overflow-hidden relative">
      {/* Decorative background element for the card */}
      <div className="absolute -top-24 -right-24 w-64 h-64 bg-primary/5 rounded-full blur-[80px] pointer-events-none" />
      
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-2xl">
          <Fingerprint className="w-6 h-6 text-primary" />
          Issue New Token
        </CardTitle>
        <CardDescription>
          Generate a cryptographic bypass token for the CAPTCHA verification system.
        </CardDescription>
      </CardHeader>
      
      <CardContent className="space-y-6">
        <div className="flex flex-col sm:flex-row gap-4">
          <Button 
            onClick={handleGenerate} 
            disabled={isPending}
            size="lg"
            className="w-full sm:w-auto min-w-[200px]"
          >
            {isPending ? (
              <>
                <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                Processing...
              </>
            ) : (
              <>
                <Terminal className="mr-2 h-5 w-5" />
                Generate Secure Token
              </>
            )}
          </Button>
        </div>

        <div className="relative">
          <div className="absolute inset-0 bg-gradient-to-r from-primary/10 to-accent/10 rounded-xl blur-xl opacity-50" />
          <div className="relative bg-black/40 border border-border/80 rounded-xl p-4 sm:p-6 shadow-inner">
            <div className="flex justify-between items-center mb-3">
              <h4 className="text-sm font-medium text-muted-foreground uppercase tracking-wider">Output Signature</h4>
              {result && (
                <Button 
                  variant="ghost" 
                  size="sm" 
                  className="h-8 text-muted-foreground hover:text-primary"
                  onClick={handleCopy}
                >
                  {copied ? <Check className="w-4 h-4 text-success mr-2" /> : <Copy className="w-4 h-4 mr-2" />}
                  {copied ? "Copied" : "Copy"}
                </Button>
              )}
            </div>
            
            <div className="bg-background/80 rounded-lg p-4 font-mono text-sm sm:text-base break-all min-h-[100px] flex items-center justify-center border border-border/30 relative overflow-hidden">
              <AnimatePresence mode="wait">
                {isPending ? (
                  <motion.div 
                    key="loading"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="text-primary flex flex-col items-center gap-2"
                  >
                    <div className="w-full max-w-[200px] h-1 bg-secondary rounded-full overflow-hidden">
                      <motion.div 
                        className="h-full bg-primary"
                        animate={{ x: ["-100%", "100%"] }}
                        transition={{ repeat: Infinity, duration: 1, ease: "linear" }}
                      />
                    </div>
                    <span className="text-xs opacity-70">Computing cryptographic signature...</span>
                  </motion.div>
                ) : result ? (
                  <motion.div 
                    key="result"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="text-primary-foreground w-full relative z-10 leading-relaxed"
                  >
                    <span className="text-primary opacity-50 select-none mr-2">{'>'}</span>
                    {result.token}
                  </motion.div>
                ) : (
                  <motion.div 
                    key="empty"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="text-muted-foreground/50"
                  >
                    Awaiting generation...
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Matrix rain / scanning line effect when token exists */}
              {result && !isPending && (
                <motion.div 
                  className="absolute inset-0 bg-gradient-to-b from-transparent via-primary/5 to-transparent h-[20%] w-full z-0"
                  animate={{ top: ["-20%", "120%"] }}
                  transition={{ repeat: Infinity, duration: 3, ease: "linear" }}
                />
              )}
            </div>

            {/* Metadata Footer */}
            <AnimatePresence>
              {result && !isPending && (
                <motion.div 
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  className="mt-4 pt-4 border-t border-border/50 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs"
                >
                  <div>
                    <span className="block text-muted-foreground mb-1">ID</span>
                    <span className="font-mono text-foreground">{result.tokenId.split('-')[0]}...</span>
                  </div>
                  <div>
                    <span className="block text-muted-foreground mb-1">Algorithm</span>
                    <span className="text-foreground">{result.metadata?.algorithm || 'AES-256-GCM'}</span>
                  </div>
                  <div>
                    <span className="block text-muted-foreground mb-1 flex items-center gap-1">
                      <Clock className="w-3 h-3" /> Time
                    </span>
                    <span className="text-foreground">{result.metadata?.processingTime || '42'}ms</span>
                  </div>
                  <div>
                    <span className="block text-muted-foreground mb-1">Version</span>
                    <span className="text-foreground">{result.metadata?.version || 'v2.1.0'}</span>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
