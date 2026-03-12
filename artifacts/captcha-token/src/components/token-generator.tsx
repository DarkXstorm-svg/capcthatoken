import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Fingerprint, Copy, Check, Terminal, Loader2, Clock, Download, ListChecks, ChevronUp, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useGenerateTokenBatch, getGetTokenHistoryQueryKey, getGetTokenStatsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/components/ui/use-toast";

export function TokenGenerator() {
  const [count, setCount] = useState(1);
  const [copiedAll, setCopiedAll] = useState(false);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [showAll, setShowAll] = useState(false);
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const batchMutation = useGenerateTokenBatch({
    mutation: {
      onSuccess: (data) => {
        queryClient.invalidateQueries({ queryKey: getGetTokenHistoryQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetTokenStatsQueryKey() });
        setShowAll(false);
        showToast({
          title: `${data.count} Token${data.count > 1 ? "s" : ""} Generated`,
          description: `${data.count} secure CAPTCHA token${data.count > 1 ? "s have" : " has"} been issued.`,
          variant: "success",
        });
      },
      onError: (error) => {
        showToast({
          title: "Generation Failed",
          description: (error as Error).message || "Could not generate tokens. Please try again.",
          variant: "destructive",
        });
      },
    },
  });

  const handleGenerate = () => {
    batchMutation.mutate({ data: { count, referer: window.location.origin } });
  };

  const tokens: string[] = batchMutation.data?.tokens ?? [];

  const handleCopyOne = (token: string, index: number) => {
    navigator.clipboard.writeText(token);
    setCopiedIndex(index);
    setTimeout(() => setCopiedIndex(null), 2000);
    showToast({ title: "Token Copied", description: "Ready to paste." });
  };

  const handleCopyAll = () => {
    if (!tokens.length) return;
    navigator.clipboard.writeText(tokens.join("\n"));
    setCopiedAll(true);
    setTimeout(() => setCopiedAll(false), 2000);
    showToast({
      title: "All Tokens Copied",
      description: `${tokens.length} tokens copied to clipboard.`,
      variant: "success",
    });
  };

  const handleDownload = () => {
    if (!tokens.length) return;
    const content = tokens.join("\n");
    const blob = new Blob([content], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tokens_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast({ title: "Downloaded", description: `token.txt saved with ${tokens.length} token(s).` });
  };

  const isPending = batchMutation.isPending;
  const hasTokens = tokens.length > 0;
  const PREVIEW_COUNT = 5;
  const displayedTokens = showAll ? tokens : tokens.slice(0, PREVIEW_COUNT);

  return (
    <Card className="col-span-1 lg:col-span-2 overflow-hidden relative">
      <div className="absolute -top-24 -right-24 w-64 h-64 bg-primary/5 rounded-full blur-[80px] pointer-events-none" />

      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-2xl">
          <Fingerprint className="w-6 h-6 text-primary" />
          Issue New Token
        </CardTitle>
        <CardDescription>
          Generate one or more cryptographic CAPTCHA tokens instantly.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-6">
        {/* Controls Row */}
        <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
          {/* Count Input */}
          <div className="flex items-center gap-2">
            <label className="text-sm font-medium text-muted-foreground whitespace-nowrap">
              Quantity:
            </label>
            <div className="flex items-center border border-border rounded-lg overflow-hidden bg-background/60">
              <button
                className="px-2 py-1.5 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                onClick={() => setCount((c) => Math.max(1, c - 1))}
                disabled={isPending || count <= 1}
                type="button"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
              <input
                type="number"
                min={1}
                max={500}
                value={count}
                onChange={(e) => {
                  const v = parseInt(e.target.value, 10);
                  if (!isNaN(v)) setCount(Math.min(500, Math.max(1, v)));
                }}
                disabled={isPending}
                className="w-16 text-center bg-transparent font-mono text-sm py-1.5 focus:outline-none text-foreground"
              />
              <button
                className="px-2 py-1.5 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                onClick={() => setCount((c) => Math.min(500, c + 1))}
                disabled={isPending || count >= 500}
                type="button"
              >
                <ChevronUp className="w-4 h-4" />
              </button>
            </div>
            <span className="text-xs text-muted-foreground">(max 500)</span>
          </div>

          {/* Generate Button */}
          <Button
            onClick={handleGenerate}
            disabled={isPending}
            size="lg"
            className="w-full sm:w-auto min-w-[200px]"
          >
            {isPending ? (
              <>
                <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                Generating{count > 1 ? ` ${count} tokens` : ""}...
              </>
            ) : (
              <>
                <Terminal className="mr-2 h-5 w-5" />
                Generate {count > 1 ? `${count} Tokens` : "Token"}
              </>
            )}
          </Button>
        </div>

        {/* Output Area */}
        <div className="relative">
          <div className="absolute inset-0 bg-gradient-to-r from-primary/10 to-accent/10 rounded-xl blur-xl opacity-50" />
          <div className="relative bg-black/40 border border-border/80 rounded-xl p-4 sm:p-6 shadow-inner">

            {/* Header row */}
            <div className="flex justify-between items-center mb-3">
              <h4 className="text-sm font-medium text-muted-foreground uppercase tracking-wider">
                {hasTokens ? `Output — ${tokens.length} Token${tokens.length > 1 ? "s" : ""}` : "Output Signature"}
              </h4>
              {hasTokens && !isPending && (
                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 text-muted-foreground hover:text-primary"
                    onClick={handleCopyAll}
                  >
                    {copiedAll ? (
                      <Check className="w-4 h-4 text-green-400 mr-1.5" />
                    ) : (
                      <ListChecks className="w-4 h-4 mr-1.5" />
                    )}
                    {copiedAll ? "Copied!" : "Copy All"}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 text-muted-foreground hover:text-primary"
                    onClick={handleDownload}
                  >
                    <Download className="w-4 h-4 mr-1.5" />
                    token.txt
                  </Button>
                </div>
              )}
            </div>

            {/* Token list / loading / empty */}
            <div className="bg-background/80 rounded-lg border border-border/30 relative overflow-hidden min-h-[100px]">
              <AnimatePresence mode="wait">
                {isPending ? (
                  <motion.div
                    key="loading"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="flex flex-col items-center justify-center gap-2 py-10 text-primary"
                  >
                    <div className="w-full max-w-[220px] h-1 bg-secondary rounded-full overflow-hidden">
                      <motion.div
                        className="h-full bg-primary"
                        animate={{ x: ["-100%", "100%"] }}
                        transition={{ repeat: Infinity, duration: 1, ease: "linear" }}
                      />
                    </div>
                    <span className="text-xs opacity-70">
                      Computing {count} cryptographic signature{count > 1 ? "s" : ""}...
                    </span>
                  </motion.div>
                ) : hasTokens ? (
                  <motion.div
                    key="results"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="divide-y divide-border/30"
                  >
                    {displayedTokens.map((token, i) => (
                      <motion.div
                        key={i}
                        initial={{ opacity: 0, x: -8 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: i * 0.03 }}
                        className="flex items-center gap-3 px-4 py-2.5 group hover:bg-white/5 transition-colors"
                      >
                        <span className="text-primary/40 font-mono text-xs w-6 shrink-0 text-right select-none">
                          {i + 1}
                        </span>
                        <span className="font-mono text-xs sm:text-sm text-primary/90 break-all flex-1 leading-relaxed">
                          {token}
                        </span>
                        <button
                          onClick={() => handleCopyOne(token, i)}
                          className="shrink-0 opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded hover:bg-white/10"
                          title="Copy token"
                        >
                          {copiedIndex === i ? (
                            <Check className="w-3.5 h-3.5 text-green-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5 text-muted-foreground" />
                          )}
                        </button>
                      </motion.div>
                    ))}

                    {/* Show more / less */}
                    {tokens.length > PREVIEW_COUNT && (
                      <div className="flex justify-center py-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-xs text-muted-foreground hover:text-foreground"
                          onClick={() => setShowAll((v) => !v)}
                        >
                          {showAll
                            ? `Show less`
                            : `Show all ${tokens.length} tokens`}
                        </Button>
                      </div>
                    )}
                  </motion.div>
                ) : (
                  <motion.div
                    key="empty"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="flex items-center justify-center py-12 text-muted-foreground/50 font-mono text-sm"
                  >
                    Awaiting generation...
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Metadata Footer for single token */}
            <AnimatePresence>
              {hasTokens && !isPending && tokens.length === 1 && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  className="mt-4 pt-4 border-t border-border/50 grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs"
                >
                  <div>
                    <span className="block text-muted-foreground mb-1">Algorithm</span>
                    <span className="text-foreground">SHA-256</span>
                  </div>
                  <div>
                    <span className="block text-muted-foreground mb-1 flex items-center gap-1">
                      <Clock className="w-3 h-3" /> Time
                    </span>
                    <span className="text-foreground">{batchMutation.data ? `${Date.now() - new Date(batchMutation.data.generatedAt).getTime() < 5000 ? "<100" : "~100"}ms` : "--"}</span>
                  </div>
                  <div>
                    <span className="block text-muted-foreground mb-1">Version</span>
                    <span className="text-foreground">v1.1</span>
                  </div>
                </motion.div>
              )}
              {hasTokens && !isPending && tokens.length > 1 && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  className="mt-4 pt-4 border-t border-border/50 flex items-center gap-6 text-xs text-muted-foreground"
                >
                  <span><span className="text-foreground font-medium">{tokens.length}</span> tokens generated</span>
                  <span>Algorithm: <span className="text-foreground">SHA-256</span></span>
                  <span>Version: <span className="text-foreground">v1.1</span></span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
