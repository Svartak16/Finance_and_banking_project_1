import { useState } from "react";
import { useListFeeds, useTriggerIngestion, getListFeedsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Layout, PageHeader, cn } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { CloudDownload, Database, ServerCrash, CheckCircle2, Clock, Play } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import type { IngestionResult } from "@workspace/api-client-react";

export default function Ingestion() {
  const { data, isLoading } = useListFeeds();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [resultModalOpen, setResultModalOpen] = useState(false);
  const [lastResult, setLastResult] = useState<IngestionResult | null>(null);

  const triggerMutation = useTriggerIngestion({
    mutation: {
      onSuccess: (res) => {
        queryClient.invalidateQueries({ queryKey: getListFeedsQueryKey() });
        setLastResult(res);
        setResultModalOpen(true);
        toast({ title: "Ingestion complete", description: `Added ${res.newIndicators} new IOCs.` });
      },
      onError: (err: any) => {
        toast({ title: "Ingestion failed", description: err.message, variant: "destructive" });
      }
    }
  });

  return (
    <Layout>
      <PageHeader title="OSINT Ingestion" description="Manage external threat intelligence feeds and manual ingestion.">
        <Button 
          size="lg"
          className="bg-primary hover:bg-primary/90 text-primary-foreground font-bold shadow-[0_0_20px_hsl(var(--primary)/0.4)] transition-all hover:scale-105"
          disabled={triggerMutation.isPending}
          onClick={() => triggerMutation.mutate({ data: {} })}
        >
          {triggerMutation.isPending ? (
            <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin mr-2" /> Syncing...</>
          ) : (
            <><Play className="w-4 h-4 mr-2 fill-current" /> Run All Feeds</>
          )}
        </Button>
      </PageHeader>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {isLoading ? (
           [1,2,3].map(i => <Card key={i} className="h-48 animate-pulse bg-card/40 border-border/50" />)
        ) : data?.feeds.map(feed => (
          <Card key={feed.name} className="bg-card/40 backdrop-blur border-border/50 glow-card hover:border-primary/50 transition-colors">
            <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
              <div className="space-y-1">
                <CardTitle className="text-lg flex items-center gap-2">
                  <Database className="w-5 h-5 text-primary" />
                  {feed.label}
                </CardTitle>
                <p className="text-sm text-muted-foreground font-mono">{feed.name}</p>
              </div>
              <FeedStatusBadge status={feed.status} />
            </CardHeader>
            <CardContent className="pt-4">
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground flex items-center gap-2"><Clock className="w-4 h-4" /> Last Sync</span>
                  <span className="font-medium text-foreground">
                    {feed.lastRun ? formatDistanceToNow(new Date(feed.lastRun), { addSuffix: true }) : 'Never'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">IOCs Sourced</span>
                  <span className="font-mono text-primary">{feed.lastCount?.toLocaleString() || 0}</span>
                </div>
              </div>
            </CardContent>
            <CardFooter className="pt-0 justify-between items-center text-xs">
               <span className={cn("px-2 py-1 rounded", feed.requiresApiKey ? "bg-amber-500/10 text-amber-500" : "bg-emerald-500/10 text-emerald-500")}>
                 {feed.requiresApiKey ? 'API Key Required' : 'Public Feed'}
               </span>
               <Button variant="ghost" size="sm" className="h-8 text-muted-foreground hover:text-primary" onClick={() => triggerMutation.mutate({ data: { feeds: [feed.name as any] } })}>
                 Sync Only
               </Button>
            </CardFooter>
          </Card>
        ))}
      </div>

      <Dialog open={resultModalOpen} onOpenChange={setResultModalOpen}>
        <DialogContent className="sm:max-w-[600px] border-border bg-card">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CheckCircle2 className="w-6 h-6 text-emerald-500" />
              Ingestion Run Complete
            </DialogTitle>
          </DialogHeader>
          {lastResult && (
            <div className="space-y-6 mt-4">
              <div className="grid grid-cols-3 gap-4">
                <div className="bg-secondary/50 p-4 rounded-lg text-center border border-border">
                  <p className="text-sm text-muted-foreground mb-1">Processed</p>
                  <p className="text-2xl font-mono text-foreground">{lastResult.ingested}</p>
                </div>
                <div className="bg-secondary/50 p-4 rounded-lg text-center border border-border">
                  <p className="text-sm text-muted-foreground mb-1">Deduplicated</p>
                  <p className="text-2xl font-mono text-amber-500">{lastResult.deduplicated}</p>
                </div>
                <div className="bg-primary/10 p-4 rounded-lg text-center border border-primary/20">
                  <p className="text-sm text-primary mb-1">New IOCs</p>
                  <p className="text-2xl font-mono text-primary font-bold">+{lastResult.newIndicators}</p>
                </div>
              </div>

              <div>
                <h4 className="text-sm font-semibold mb-3 text-muted-foreground uppercase tracking-wider">Feed Breakdown</h4>
                <div className="space-y-2">
                  {lastResult.feedResults.map(fr => (
                    <div key={fr.feed} className="flex items-center justify-between p-3 rounded bg-background border border-border/50">
                      <div className="flex items-center gap-3">
                        {fr.status === 'success' ? <CheckCircle2 className="w-4 h-4 text-emerald-500" /> : <ServerCrash className="w-4 h-4 text-destructive" />}
                        <span className="font-medium font-mono text-sm">{fr.feed}</span>
                      </div>
                      <div className="text-sm">
                        {fr.status === 'success' ? (
                          <span className="text-emerald-500 font-mono">+{fr.count} retrieved</span>
                        ) : (
                          <span className="text-destructive">{fr.error || 'Failed'}</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="text-xs text-muted-foreground text-right font-mono">
                Duration: {(lastResult.durationMs / 1000).toFixed(2)}s
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </Layout>
  );
}

function FeedStatusBadge({ status }: { status: string }) {
  switch (status) {
    case 'active':
      return <Badge className="bg-emerald-500/10 text-emerald-500 border-emerald-500/20"><div className="w-1.5 h-1.5 rounded-full bg-emerald-500 mr-1.5 animate-pulse"/> Active</Badge>;
    case 'error':
      return <Badge className="bg-destructive/10 text-destructive border-destructive/20"><ServerCrash className="w-3 h-3 mr-1" /> Error</Badge>;
    case 'unconfigured':
      return <Badge variant="outline" className="text-amber-500 border-amber-500/50">Needs Config</Badge>;
    default:
      return <Badge variant="outline" className="text-muted-foreground">Idle</Badge>;
  }
}
