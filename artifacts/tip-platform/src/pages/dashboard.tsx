import { useGetDashboardStats } from "@workspace/api-client-react";
import { Layout, PageHeader, cn } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ShieldAlert, Shield, Activity, RefreshCw } from "lucide-react";
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer,
  PieChart, Pie, Cell
} from "recharts";
import { format } from "date-fns";

const PIE_COLORS = ['#06b6d4', '#ef4444', '#f59e0b', '#8b5cf6', '#10b981'];

export default function Dashboard() {
  const { data: stats, isLoading, isError } = useGetDashboardStats();

  if (isLoading) {
    return (
      <Layout>
        <PageHeader title="SOC Dashboard" description="Real-time threat landscape overview." />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          {[1,2,3,4].map(i => (
            <div key={i} className="h-32 bg-card rounded-xl border border-border/50 animate-pulse" />
          ))}
        </div>
      </Layout>
    );
  }

  if (isError || !stats) {
    return (
      <Layout>
        <PageHeader title="SOC Dashboard" />
        <div className="p-6 bg-destructive/10 border border-destructive/20 text-destructive rounded-xl">
          Failed to load dashboard statistics. Ensure the API is running.
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <PageHeader title="SOC Dashboard" description="Real-time threat landscape overview." />
      
      {/* KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        <KpiCard 
          title="Total Indicators" 
          value={stats.totalIndicators} 
          icon={Activity} 
          trend="+12% from yesterday" 
        />
        <KpiCard 
          title="High-Risk IOCs" 
          value={stats.highRiskIndicators} 
          icon={ShieldAlert} 
          trend="Action required" 
          alert
        />
        <KpiCard 
          title="Active Blocks" 
          value={stats.activeBlocks} 
          icon={Shield} 
          trend="Currently enforced" 
          highlight
        />
        <KpiCard 
          title="New (24h)" 
          value={stats.indicatorsLast24h} 
          icon={RefreshCw} 
          trend="Recently ingested" 
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
        {/* Risk Distribution Chart */}
        <Card className="lg:col-span-2 glow-card bg-card/40 backdrop-blur">
          <CardHeader>
            <CardTitle>Risk Score Distribution</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.riskDistribution} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                  <XAxis dataKey="label" stroke="hsl(var(--muted-foreground))" fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} tickLine={false} axisLine={false} />
                  <RechartsTooltip 
                    contentStyle={{ backgroundColor: 'hsl(var(--card))', borderColor: 'hsl(var(--border))', borderRadius: '8px' }}
                    itemStyle={{ color: 'hsl(var(--foreground))' }}
                  />
                  <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                    {stats.riskDistribution.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={
                        entry.label === 'Critical' ? 'hsl(var(--destructive))' :
                        entry.label === 'High' ? '#f59e0b' :
                        entry.label === 'Medium' ? 'hsl(var(--primary))' : '#10b981'
                      } />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* IOC Types Pie Chart */}
        <Card className="glow-card bg-card/40 backdrop-blur">
          <CardHeader>
            <CardTitle>Indicator Types</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col items-center justify-center">
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={stats.indicatorTypeBreakdown}
                    innerRadius={60}
                    outerRadius={90}
                    paddingAngle={5}
                    dataKey="count"
                    nameKey="type"
                    stroke="none"
                  >
                    {stats.indicatorTypeBreakdown.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <RechartsTooltip 
                    contentStyle={{ backgroundColor: 'hsl(var(--card))', borderColor: 'hsl(var(--border))', borderRadius: '8px' }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="flex flex-wrap justify-center gap-3 mt-2">
              {stats.indicatorTypeBreakdown.map((type, i) => (
                <div key={type.type} className="flex items-center gap-2 text-xs">
                  <div className="w-3 h-3 rounded-full" style={{ backgroundColor: PIE_COLORS[i % PIE_COLORS.length] }} />
                  <span className="text-muted-foreground uppercase">{type.type}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Top Sources */}
        <Card className="bg-card/40 backdrop-blur">
          <CardHeader>
            <CardTitle>Top Threat Sources</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {stats.topSources.map((source, i) => (
                <div key={source.source} className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-6 h-6 rounded bg-secondary flex items-center justify-center text-xs font-bold text-muted-foreground">
                      {i + 1}
                    </div>
                    <span className="font-medium">{source.source}</span>
                  </div>
                  <div className="text-primary font-mono">{source.count.toLocaleString()}</div>
                </div>
              ))}
              {stats.topSources.length === 0 && <div className="text-muted-foreground text-sm">No source data available.</div>}
            </div>
          </CardContent>
        </Card>

        {/* Recent Audit Logs */}
        <Card className="bg-card/40 backdrop-blur">
          <CardHeader>
            <CardTitle>Recent Activity</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {stats.recentActivity.slice(0, 5).map((log) => (
                <div key={log.id} className="flex flex-col border-l-2 pl-4 py-1 border-border">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold">{log.action}</span>
                    <span className="text-xs text-muted-foreground font-mono">{format(new Date(log.createdAt), 'HH:mm:ss')}</span>
                  </div>
                  <span className="text-sm text-muted-foreground mt-1 truncate">
                    {log.actor} on {log.targetType} {log.targetValue ? `(${log.targetValue})` : ''}
                  </span>
                </div>
              ))}
              {stats.recentActivity.length === 0 && <div className="text-muted-foreground text-sm">No recent activity.</div>}
            </div>
          </CardContent>
        </Card>
      </div>
    </Layout>
  );
}

function KpiCard({ title, value, icon: Icon, trend, alert = false, highlight = false }: any) {
  return (
    <Card className={cn(
      "relative overflow-hidden transition-all duration-300",
      alert ? "bg-destructive/5 border-destructive/30" : 
      highlight ? "bg-primary/5 border-primary/30" : "bg-card/40 border-border/50"
    )}>
      <CardContent className="p-6">
        <div className="flex justify-between items-start">
          <div className="space-y-2">
            <p className="text-sm font-medium text-muted-foreground">{title}</p>
            <p className={cn(
              "text-3xl font-bold font-mono tracking-tight",
              alert ? "text-destructive" : highlight ? "text-primary drop-shadow-[0_0_10px_rgba(6,182,212,0.5)]" : "text-foreground"
            )}>
              {typeof value === 'number' ? value.toLocaleString() : value}
            </p>
          </div>
          <div className={cn(
            "p-3 rounded-xl",
            alert ? "bg-destructive/10 text-destructive" : highlight ? "bg-primary/10 text-primary" : "bg-secondary text-muted-foreground"
          )}>
            <Icon className="w-5 h-5" />
          </div>
        </div>
        <div className="mt-4 flex items-center text-xs text-muted-foreground">
          {trend}
        </div>
      </CardContent>
    </Card>
  );
}
