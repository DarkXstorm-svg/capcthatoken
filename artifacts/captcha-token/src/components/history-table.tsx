import { useState } from "react";
import { useGetTokenHistory, getGetTokenStatsQueryKey } from "@workspace/api-client-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { format } from "date-fns";
import { History, Copy, RefreshCw, Loader2, ListChecks, Download, Check, Trash2 } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import { motion, AnimatePresence } from "framer-motion";
import { useQueryClient } from "@tanstack/react-query";

export function HistoryTable() {
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [copiedAll, setCopiedAll] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  
  const { data, isLoading, refetch, isRefetching } = useGetTokenHistory({
    limit: 50
  });

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await refetch();
    setIsRefreshing(false);
  };

  const handleCopy = (token: string) => {
    navigator.clipboard.writeText(token);
    showToast({
      title: "Token Copied",
      description: "Ready to use.",
      variant: "success"
    });
  };

  const handleCopyAll = () => {
    const tokens = data?.tokens ?? [];
    if (!tokens.length) return;
    navigator.clipboard.writeText(tokens.map((t) => t.token).join("\n"));
    setCopiedAll(true);
    setTimeout(() => setCopiedAll(false), 2000);
    showToast({
      title: "All Tokens Copied",
      description: `${tokens.length} tokens copied to clipboard.`,
      variant: "success",
    });
  };

  const handleDeleteAll = async () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      setTimeout(() => setConfirmDelete(false), 3000);
      return;
    }
    setIsDeleting(true);
    setConfirmDelete(false);
    try {
      const res = await fetch("/api/token/all", { method: "DELETE" });
      if (!res.ok) throw new Error("Delete failed");
      await refetch();
      queryClient.invalidateQueries({ queryKey: getGetTokenStatsQueryKey() });
      showToast({ title: "Cleared", description: "All tokens have been deleted.", variant: "success" });
    } catch {
      showToast({ title: "Error", description: "Could not delete tokens.", variant: "destructive" });
    } finally {
      setIsDeleting(false);
    }
  };

  const handleDownloadAll = () => {
    const tokens = data?.tokens ?? [];
    if (!tokens.length) return;
    const content = tokens.map((t) => t.token).join("\n");
    const blob = new Blob([content], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tokens_${new Date().toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast({ title: "Downloaded", description: `token.txt saved with ${tokens.length} token(s).` });
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'valid':
        return <Badge variant="success">Valid</Badge>;
      case 'used':
        return <Badge variant="warning">Consumed</Badge>;
      case 'expired':
        return <Badge variant="secondary" className="opacity-70">Expired</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const truncateToken = (token: string) => {
    if (token.length <= 24) return token;
    return `${token.substring(0, 12)}...${token.substring(token.length - 8)}`;
  };

  return (
    <Card className="mt-8 border-t-4 border-t-secondary">
      <CardHeader className="flex flex-row items-center justify-between py-4 flex-wrap gap-2">
        <CardTitle className="text-lg flex items-center gap-2">
          <History className="w-5 h-5 text-muted-foreground" />
          Recent Issuances
          {data?.total ? (
            <span className="text-xs font-normal text-muted-foreground">({data.total} total)</span>
          ) : null}
        </CardTitle>
        <div className="flex items-center gap-2">
          {(data?.tokens?.length ?? 0) > 0 && (
            <>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleCopyAll}
                className="h-8 text-muted-foreground hover:text-primary"
              >
                {copiedAll ? (
                  <Check className="w-4 h-4 mr-1.5 text-green-400" />
                ) : (
                  <ListChecks className="w-4 h-4 mr-1.5" />
                )}
                {copiedAll ? "Copied!" : "Copy All"}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleDownloadAll}
                className="h-8 text-muted-foreground hover:text-primary"
              >
                <Download className="w-4 h-4 mr-1.5" />
                token.txt
              </Button>
            </>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={handleDeleteAll}
            disabled={isDeleting || (data?.tokens?.length ?? 0) === 0}
            className={`h-8 ${confirmDelete ? "text-red-400 hover:text-red-300" : "text-muted-foreground hover:text-red-400"}`}
          >
            {isDeleting ? (
              <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
            ) : (
              <Trash2 className="w-4 h-4 mr-1.5" />
            )}
            {confirmDelete ? "Confirm?" : "Delete All"}
          </Button>
          <Button 
            variant="ghost" 
            size="sm" 
            onClick={handleRefresh}
            disabled={isRefetching || isLoading}
            className="h-8"
          >
            <RefreshCw className={`w-4 h-4 mr-2 ${isRefetching || isRefreshing ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-muted-foreground uppercase bg-secondary/50 border-y border-border/50">
              <tr>
                <th className="px-6 py-3 font-medium">Status</th>
                <th className="px-6 py-3 font-medium">Token Signature</th>
                <th className="px-6 py-3 font-medium">Generated At</th>
                <th className="px-6 py-3 font-medium">Expires At</th>
                <th className="px-6 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              <AnimatePresence>
                {isLoading ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-12 text-center text-muted-foreground">
                      <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-primary" />
                      Loading history...
                    </td>
                  </tr>
                ) : data?.tokens.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-12 text-center text-muted-foreground">
                      No tokens generated yet.
                    </td>
                  </tr>
                ) : (
                  data?.tokens.map((record, index) => (
                    <motion.tr 
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: index * 0.05 }}
                      key={record.id} 
                      className="border-b border-border/50 hover:bg-muted/30 transition-colors group"
                    >
                      <td className="px-6 py-4 whitespace-nowrap">
                        {getStatusBadge(record.status)}
                      </td>
                      <td className="px-6 py-4 font-mono text-primary/90">
                        {truncateToken(record.token)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-muted-foreground">
                        {format(new Date(record.generatedAt), "MMM d, HH:mm:ss")}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-muted-foreground">
                        {record.expiresAt ? format(new Date(record.expiresAt), "MMM d, HH:mm:ss") : 'Never'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right">
                        <Button 
                          variant="ghost" 
                          size="icon"
                          onClick={() => handleCopy(record.token)}
                          className="opacity-0 group-hover:opacity-100 transition-opacity h-8 w-8"
                          title="Copy full token"
                        >
                          <Copy className="w-4 h-4 text-muted-foreground hover:text-primary transition-colors" />
                        </Button>
                      </td>
                    </motion.tr>
                  ))
                )}
              </AnimatePresence>
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
