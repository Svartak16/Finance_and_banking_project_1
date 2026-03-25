import { useState } from "react";
import { 
  useListIndicators, 
  useCreateIndicator, 
  useDeleteIndicator,
  getListIndicatorsQueryKey
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Layout, PageHeader } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Plus, Search, Trash2, Shield, AlertTriangle } from "lucide-react";
import { format } from "date-fns";

export default function Indicators() {
  const [typeFilter, setTypeFilter] = useState<string>("");
  const [minRisk, setMinRisk] = useState<string>("");
  const [isAddOpen, setIsAddOpen] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const queryParams = {
    ...(typeFilter ? { type: typeFilter as any } : {}),
    ...(minRisk ? { minRiskScore: Number(minRisk) } : {}),
    limit: 100
  };

  const { data, isLoading } = useListIndicators(queryParams);
  
  const createMutation = useCreateIndicator({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListIndicatorsQueryKey() });
        setIsAddOpen(false);
        toast({ title: "Indicator added successfully", className: "bg-emerald-500/10 text-emerald-500 border-emerald-500/20" });
      },
      onError: (err: any) => {
        toast({ title: "Failed to add indicator", description: err.message, variant: "destructive" });
      }
    }
  });

  const deleteMutation = useDeleteIndicator({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListIndicatorsQueryKey() });
        toast({ title: "Indicator deleted" });
      }
    }
  });

  const handleCreate = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    createMutation.mutate({
      data: {
        value: fd.get("value") as string,
        type: fd.get("type") as any,
        source: fd.get("source") as string,
        riskScore: Number(fd.get("riskScore")) || 0,
        description: fd.get("description") as string,
      }
    });
  };

  return (
    <Layout>
      <PageHeader title="Threat Indicators (IOCs)" description="Manage and monitor identified threat indicators.">
        <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
          <DialogTrigger asChild>
            <Button className="bg-primary text-primary-foreground hover:bg-primary/90 shadow-[0_0_15px_hsl(var(--primary)/0.3)]">
              <Plus className="w-4 h-4 mr-2" /> Add Indicator
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[500px] border-border bg-card">
            <DialogHeader>
              <DialogTitle>Add Threat Indicator</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleCreate} className="space-y-4 mt-4">
              <div className="space-y-2">
                <Label htmlFor="value">Indicator Value</Label>
                <Input id="value" name="value" placeholder="e.g., 192.168.1.1 or evil.com" required className="font-mono bg-background" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="type">Type</Label>
                  <select 
                    id="type" 
                    name="type" 
                    required
                    className="flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <option value="ip">IP Address</option>
                    <option value="domain">Domain</option>
                    <option value="url">URL</option>
                    <option value="hash">File Hash</option>
                    <option value="email">Email</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="riskScore">Risk Score (0-100)</Label>
                  <Input id="riskScore" name="riskScore" type="number" min="0" max="100" required className="bg-background" />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="source">Source</Label>
                <Input id="source" name="source" placeholder="e.g., Manual, AlienVault" required className="bg-background" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="description">Description (Optional)</Label>
                <Input id="description" name="description" placeholder="Context about this threat..." className="bg-background" />
              </div>
              <div className="pt-4 flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setIsAddOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={createMutation.isPending}>
                  {createMutation.isPending ? "Adding..." : "Add Indicator"}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </PageHeader>

      {/* Filters */}
      <Card className="p-4 mb-6 bg-card/40 backdrop-blur border-border/50 flex flex-col sm:flex-row gap-4">
        <div className="flex-1 flex gap-4">
          <div className="relative max-w-xs w-full">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <select 
              value={typeFilter} 
              onChange={(e) => setTypeFilter(e.target.value)}
              className="flex h-10 w-full items-center justify-between rounded-md border border-input bg-background pl-9 pr-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
            >
              <option value="">All Types</option>
              <option value="ip">IP Address</option>
              <option value="domain">Domain</option>
              <option value="url">URL</option>
              <option value="hash">File Hash</option>
            </select>
          </div>
          <div className="max-w-[200px] w-full relative">
            <AlertTriangle className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input 
              type="number" 
              placeholder="Min Risk Score" 
              value={minRisk} 
              onChange={(e) => setMinRisk(e.target.value)}
              className="pl-9 bg-background"
            />
          </div>
        </div>
        <div className="text-sm text-muted-foreground flex items-center">
          {data?.total || 0} Indicators Found
        </div>
      </Card>

      {/* Table */}
      <Card className="bg-card/40 backdrop-blur border-border/50 overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-secondary/50">
              <TableRow className="border-border/50 hover:bg-transparent">
                <TableHead className="font-semibold text-foreground">Value</TableHead>
                <TableHead className="font-semibold text-foreground">Type</TableHead>
                <TableHead className="font-semibold text-foreground">Risk Score</TableHead>
                <TableHead className="font-semibold text-foreground">Source</TableHead>
                <TableHead className="font-semibold text-foreground">Last Seen</TableHead>
                <TableHead className="font-semibold text-foreground">Status</TableHead>
                <TableHead className="w-[80px]"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={7} className="h-32 text-center text-muted-foreground">
                    <div className="flex flex-col items-center justify-center space-y-3">
                      <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
                      <p>Loading threat data...</p>
                    </div>
                  </TableCell>
                </TableRow>
              ) : data?.indicators.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="h-32 text-center text-muted-foreground">
                    No indicators found matching the criteria.
                  </TableCell>
                </TableRow>
              ) : (
                data?.indicators.map((ioc) => (
                  <TableRow key={ioc.id} className="border-border/50 hover:bg-white/[0.02] transition-colors">
                    <TableCell className="font-mono font-medium text-primary">
                      {ioc.value}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="uppercase text-[10px] tracking-wider bg-secondary border-border">
                        {ioc.type}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <RiskBadge score={ioc.riskScore} />
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm">
                      {ioc.source}
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm font-mono">
                      {format(new Date(ioc.lastSeen), "MMM dd, HH:mm")}
                    </TableCell>
                    <TableCell>
                      {ioc.enforced ? (
                        <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-500">
                          <Shield className="w-3.5 h-3.5" /> Enforced
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">Monitored</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Button 
                        variant="ghost" 
                        size="icon" 
                        className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                        onClick={() => {
                          if (confirm('Are you sure you want to delete this indicator?')) {
                            deleteMutation.mutate({ id: ioc.id });
                          }
                        }}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </Card>
    </Layout>
  );
}

function RiskBadge({ score }: { score: number }) {
  if (score >= 80) return <Badge className="bg-destructive/10 text-destructive border-destructive/20 shadow-[0_0_10px_hsl(var(--destructive)/0.2)]">{score} Critical</Badge>;
  if (score >= 50) return <Badge className="bg-amber-500/10 text-amber-500 border-amber-500/20">{score} High</Badge>;
  if (score >= 20) return <Badge className="bg-primary/10 text-primary border-primary/20">{score} Medium</Badge>;
  return <Badge className="bg-emerald-500/10 text-emerald-500 border-emerald-500/20">{score} Low</Badge>;
}
