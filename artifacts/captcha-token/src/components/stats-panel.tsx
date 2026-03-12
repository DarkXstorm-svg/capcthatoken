import { Card, CardContent } from "@/components/ui/card";
import { useGetTokenStats } from "@workspace/api-client-react";
import { Activity, CheckCircle, XCircle, ShieldAlert, Zap } from "lucide-react";
import { motion } from "framer-motion";

export function StatsPanel() {
  // Poll stats every 10 seconds to keep dashboard alive
  const { data, isLoading, isError } = useGetTokenStats({ 
    query: { refetchInterval: 10000 } 
  });

  const stats = [
    { 
      label: "Total Generated", 
      value: data?.totalGenerated ?? "--", 
      icon: Activity, 
      color: "text-blue-400",
      bg: "bg-blue-400/10"
    },
    { 
      label: "Valid Active", 
      value: data?.validTokens ?? "--", 
      icon: CheckCircle, 
      color: "text-success",
      bg: "bg-success/10"
    },
    { 
      label: "Expired", 
      value: data?.expiredTokens ?? "--", 
      icon: XCircle, 
      color: "text-muted-foreground",
      bg: "bg-muted"
    },
    { 
      label: "Used/Consumed", 
      value: data?.usedTokens ?? "--", 
      icon: ShieldAlert, 
      color: "text-amber-400",
      bg: "bg-amber-400/10"
    },
  ];

  return (
    <div className="col-span-1 flex flex-col gap-4">
      <Card className="bg-gradient-to-br from-card to-card/50 border-primary/20 shadow-[0_0_30px_-10px_hsl(var(--primary)/0.2)]">
        <CardContent className="p-6 flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-muted-foreground mb-1">Success Rate</p>
            <div className="flex items-baseline gap-2">
              <h2 className="text-4xl font-bold font-mono text-foreground">
                {isLoading ? "--" : `${data?.successRate ?? 0}%`}
              </h2>
              {data?.successRate && data.successRate > 90 && (
                <span className="text-xs text-success flex items-center">
                  <Zap className="w-3 h-3 mr-1" /> Optimal
                </span>
              )}
            </div>
          </div>
          <div className="w-16 h-16 rounded-full border-4 border-primary/30 flex items-center justify-center relative">
            <svg className="w-full h-full absolute inset-0 -rotate-90">
              <circle 
                cx="32" cy="32" r="28" 
                fill="none" 
                stroke="hsl(var(--primary))" 
                strokeWidth="4"
                strokeDasharray={`${((data?.successRate ?? 0) / 100) * 175} 175`}
                className="transition-all duration-1000 ease-out drop-shadow-[0_0_8px_hsl(var(--primary))]"
              />
            </svg>
            <Activity className="w-6 h-6 text-primary" />
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 gap-4">
        {stats.map((stat, i) => (
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1 }}
            key={stat.label}
          >
            <Card>
              <CardContent className="p-4 flex flex-col items-center text-center justify-center min-h-[120px]">
                <div className={`p-2 rounded-lg ${stat.bg} mb-3`}>
                  <stat.icon className={`w-5 h-5 ${stat.color}`} />
                </div>
                <h3 className="text-2xl font-bold font-mono">{stat.value}</h3>
                <p className="text-xs text-muted-foreground uppercase tracking-wider mt-1">{stat.label}</p>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
