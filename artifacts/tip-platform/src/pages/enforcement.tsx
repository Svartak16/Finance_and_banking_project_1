import { useState } from "react";
import { 
  useGetDaemonStatus, 
  useListEnforcementRules, 
  useCreateEnforcementRule, 
  useDeleteEnforcementRule,
  getListEnforcementRulesQueryKey,
  getGetDaemonStatusQueryKey
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Layout, PageHeader, cn } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { ShieldAlert, Shield, Server, Activity, Unlock, Plus } from "lucide-react";
import { formatDistanceToNow } from "date-fns";

export default function Enforcement() {
  const { data: daemonStatus } = useGetDaemonStatus();
  const { data: rulesData, isLoading: rulesLoading } = useListEnforcementRules();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [isAddOpen, setIsAddOpen] = useState(false);

  const createMutation = useCreateRuleMutation(setIsAddOpen);
  const deleteMutation = useDeleteRuleMutation();

  const handleCreate = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    createMutation.mutate({
      data: {
        ipAddress: fd.get("ipAddress") as string,
        reason: fd.get("reason") as string,
        riskScore: Number(fd.get("riskScore")) || 100,
      }
    });
  };

  return (
    <Layout>
      <PageHeader title="Policy Enforcement" description="Manage active firewall rules and dynamic policy daemon.">
        <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
          <DialogTrigger asChild>
            <Button className="bg-destructive hover:bg-destructive/90 text-destructive-foreground shadow-[0_0_15px_hsl(var(--destructive)/0.3)]">
              <ShieldAlert className="w-4 h-4 mr-2" /> Manual Block
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[425px] border-border bg-card">
            <DialogHeader>
              <DialogTitle>Add Manual Block Rule</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleCreate} className="space-y-4 mt-4">
              <div className="space-y-2">
                <Label htmlFor="ipAddress">IP Address or CIDR</Label>
                <Input id="ipAddress" name="ipAddress" placeholder="e.g., 203.0.113.50" required className="font-mono bg-background" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="reason">Reason</Label>
                <Input id="reason" name="reason" placeholder="e.g., Manual block by SOC analyst" required className="bg-background" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="riskScore">Assigned Risk Score</Label>
                <Input id="riskScore" name="riskScore" type="number" defaultValue="100" min="0" max="100" className="bg-background" />
              </div>
              <div className="pt-4 flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setIsAddOpen(false)}>Cancel</Button>
                <Button type="submit" variant="destructive" disabled={createMutation.isPending}>
                  {createMutation.isPending ? "Applying..." : "Enforce Block"}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </PageHeader>

      {/* Daemon Status Card */}
      <Card className="mb-8 border-border/50 bg-card/60 backdrop-blur overflow-hidden relative">
        <div className={cn("absolute top-0 left-0 w-1 h-full", daemonStatus?.running ? "bg-emerald-500 shadow-[0_0_10px_hsl(142,71%,45%)]" : "bg-destructive shadow-[0_0_10px_hsl(0,84%,60%)]")} />
        <CardContent className="p-6">
          <div className="flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex items-center gap-6">
              <div className={cn("p-4 rounded-2xl border", daemonStatus?.running ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-500" : "bg-destructive/10 border-destructive/20 text-destructive")}>
                <Server className="w-8 h-8" />
              </div>
              <div>
                <h3 className="text-xl font-bold text-foreground flex items-center gap-3">
                  Enforcement Daemon
                  {daemonStatus?.running ? (
                    <Badge className="bg-emerald-500/10 text-emerald-500 border-emerald-500/20 uppercase tracking-widest text-[10px]">
                      <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 mr-1.5 animate-pulse" /> Online
                    </Badge>
                  ) : (
                    <Badge className="bg-destructive/10 text-destructive border-destructive/20 uppercase tracking-widest text-[10px]">Offline</Badge>
                  )}
                </h3>
                <p className="text-muted-foreground mt-1">Automatically pushes `iptables` rules for IOCs exceeding risk threshold.</p>
              </div>
            </div>

            <div className="flex flex-wrap gap-4 md:gap-8 bg-background/50 p-4 rounded-xl border border-border/50">
              <div className="space-y-1 text-center">
                <p className="text-xs text-muted-foreground uppercase tracking-wider">Risk Threshold</p>
                <p className="text-xl font-mono font-bold text-primary">&ge; {daemonStatus?.riskThreshold || 75}</p>
              </div>
              <div className="w-px bg-border/50 hidden md:block" />
              <div className="space-y-1 text-center">
                <p className="text-xs text-muted-foreground uppercase tracking-wider">Blocked (Session)</p>
                <p className="text-xl font-mono font-bold text-destructive">{daemonStatus?.blockedThisSession || 0}</p>
              </div>
              <div className="w-px bg-border/50 hidden md:block" />
              <div className="space-y-1 text-center">
                <p className="text-xs text-muted-foreground uppercase tracking-wider">Last Sync</p>
                <p className="text-xl font-mono font-medium text-foreground">
                  {daemonStatus?.lastScan ? formatDistanceToNow(new Date(daemonStatus.lastScan), { addSuffix: true }) : 'N/A'}
                </p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Active Rules Table */}
      <Card className="bg-card/40 backdrop-blur border-border/50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Shield className="w-5 h-5 text-primary" /> Active Firewall Rules</CardTitle>
          <CardDescription>IPs currently dropped at the infrastructure edge via iptables.</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader className="bg-secondary/50">
              <TableRow className="border-border/50 hover:bg-transparent">
                <TableHead className="font-semibold text-foreground">IP Address</TableHead>
                <TableHead className="font-semibold text-foreground">Reason</TableHead>
                <TableHead className="font-semibold text-foreground">Risk</TableHead>
                <TableHead className="font-semibold text-foreground">Origin</TableHead>
                <TableHead className="font-semibold text-foreground">Enforced Since</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rulesLoading ? (
                <TableRow><TableCell colSpan={6} className="h-24 text-center">Loading rules...</TableCell></TableRow>
              ) : rulesData?.rules.length === 0 ? (
                <TableRow><TableCell colSpan={6} className="h-24 text-center text-muted-foreground">No active rules.</TableCell></TableRow>
              ) : (
                rulesData?.rules.map(rule => (
                  <TableRow key={rule.id} className="border-border/50 hover:bg-white/[0.02]">
                    <TableCell className="font-mono font-bold text-destructive">{rule.ipAddress}</TableCell>
                    <TableCell className="text-sm text-muted-foreground max-w-xs truncate" title={rule.reason}>{rule.reason}</TableCell>
                    <TableCell>
                      <span className={cn("font-mono font-bold text-sm", rule.riskScore >= 80 ? "text-destructive" : "text-amber-500")}>
                        {rule.riskScore}
                      </span>
                    </TableCell>
                    <TableCell>
                      {rule.autoBlocked ? (
                        <Badge variant="outline" className="text-primary border-primary/30 bg-primary/10 text-[10px] uppercase">Auto-Daemon</Badge>
                      ) : (
                        <Badge variant="outline" className="text-muted-foreground border-border text-[10px] uppercase">Manual</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-sm font-mono text-muted-foreground">
                      {formatDistanceToNow(new Date(rule.createdAt), { addSuffix: true })}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button 
                        variant="outline" 
                        size="sm" 
                        className="h-8 border-border hover:bg-emerald-500/10 hover:text-emerald-500 hover:border-emerald-500/30 transition-colors"
                        onClick={() => {
                          if (confirm(`Remove block for ${rule.ipAddress}?`)) {
                            deleteMutation.mutate({ id: rule.id });
                          }
                        }}
                      >
                        <Unlock className="w-3.5 h-3.5 mr-1.5" /> Unblock
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </Layout>
  );
}

// Extracted mutation hooks to keep component clean
function useCreateRuleMutation(setOpen: (v: boolean) => void) {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useCreateEnforcementRule({
    mutation: {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getListEnforcementRulesQueryKey() });
        qc.invalidateQueries({ queryKey: getGetDaemonStatusQueryKey() });
        setOpen(false);
        toast({ title: "Rule applied", description: "IP has been blocked at the firewall." });
      },
      onError: (err: any) => toast({ title: "Failed to apply rule", description: err.message, variant: "destructive" })
    }
  });
}

function useDeleteRuleMutation() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useDeleteEnforcementRule({
    mutation: {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getListEnforcementRulesQueryKey() });
        qc.invalidateQueries({ queryKey: getGetDaemonStatusQueryKey() });
        toast({ title: "Rule removed", description: "IP unblocked successfully." });
      }
    }
  });
}
