import { useState } from "react";
import { useListAuditLogs } from "@workspace/api-client-react";
import { Layout, PageHeader, cn } from "@/components/layout";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FileText, Fingerprint, Search } from "lucide-react";
import { format } from "date-fns";

export default function AuditLogs() {
  const [actionFilter, setActionFilter] = useState("");
  const { data, isLoading } = useListAuditLogs({
    ...(actionFilter ? { action: actionFilter } : {}),
    limit: 50
  });

  return (
    <Layout>
      <PageHeader title="Compliance Audit Log" description="Immutable trail of system events for PCI-DSS/GDPR reporting." />
      
      <div className="mb-6 flex gap-4">
        <div className="relative max-w-xs w-full">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input 
            type="text" 
            placeholder="Filter by Action..." 
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="flex h-10 w-full items-center justify-between rounded-md border border-input bg-card/50 backdrop-blur pl-9 pr-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
          />
        </div>
      </div>

      <Card className="bg-card/40 backdrop-blur border-border/50 overflow-hidden shadow-xl">
        <CardContent className="p-0">
          <Table>
            <TableHeader className="bg-secondary/50">
              <TableRow className="border-border/50 hover:bg-transparent">
                <TableHead className="font-semibold text-foreground w-[180px]">Timestamp</TableHead>
                <TableHead className="font-semibold text-foreground">Severity</TableHead>
                <TableHead className="font-semibold text-foreground">Action</TableHead>
                <TableHead className="font-semibold text-foreground">Actor</TableHead>
                <TableHead className="font-semibold text-foreground">Target</TableHead>
                <TableHead className="font-semibold text-foreground text-right w-[150px]">Integrity Checksum</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={6} className="h-24 text-center">Loading audit trail...</TableCell></TableRow>
              ) : data?.logs.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-32 text-center text-muted-foreground">
                    <FileText className="w-8 h-8 text-muted-foreground/30 mx-auto mb-2" />
                    No audit records found.
                  </TableCell>
                </TableRow>
              ) : (
                data?.logs.map((log) => (
                  <TableRow key={log.id} className="border-border/50 hover:bg-white/[0.02] font-mono text-sm">
                    <TableCell className="text-muted-foreground whitespace-nowrap">
                      {format(new Date(log.createdAt), "yyyy-MM-dd HH:mm:ss")}
                    </TableCell>
                    <TableCell>
                      <SeverityBadge severity={log.severity} />
                    </TableCell>
                    <TableCell className="font-bold text-foreground">
                      {log.action}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {log.actor}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      <span className="font-sans font-medium">{log.targetType}</span>
                      {log.targetValue && <span className="ml-2 px-1.5 py-0.5 bg-secondary rounded text-xs">{log.targetValue}</span>}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2 text-xs text-muted-foreground/60" title={log.checksum}>
                        <Fingerprint className="w-3.5 h-3.5 text-primary/50" />
                        {log.checksum.substring(0, 8)}...
                      </div>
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

function SeverityBadge({ severity }: { severity: string }) {
  switch (severity) {
    case 'critical':
      return <Badge className="bg-destructive text-destructive-foreground hover:bg-destructive shadow-[0_0_10px_hsl(var(--destructive)/0.5)]">CRITICAL</Badge>;
    case 'warning':
      return <Badge className="bg-amber-500/20 text-amber-500 border-amber-500/30">WARNING</Badge>;
    default:
      return <Badge variant="outline" className="text-primary border-primary/30">INFO</Badge>;
  }
}
