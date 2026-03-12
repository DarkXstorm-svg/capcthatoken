import { Layout } from "@/components/layout";
import { TokenGenerator } from "@/components/token-generator";
import { StatsPanel } from "@/components/stats-panel";
import { HistoryTable } from "@/components/history-table";
import { motion } from "framer-motion";

export function Dashboard() {
  return (
    <Layout>
      <div className="space-y-8 pb-12">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8">
          {/* Main Generator Area */}
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.4, ease: "easeOut" }}
            className="lg:col-span-2"
          >
            <TokenGenerator />
          </motion.div>

          {/* Stats Sidebar */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.4, delay: 0.1, ease: "easeOut" }}
          >
            <StatsPanel />
          </motion.div>
        </div>

        {/* History Table Full Width */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.2, ease: "easeOut" }}
        >
          <HistoryTable />
        </motion.div>
      </div>
    </Layout>
  );
}
