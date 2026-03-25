import { useState } from "react";
import { 
  useListSafelist, 
  useAddToSafelist, 
  useDeleteSafelistEntry,
  getListSafelistQueryKey
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Layout, PageHeader } from "@/components/layout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { CheckCircle, ShieldCheck, Trash2, Plus } from "lucide-react";
import { format } from "date-fns";

export default function Safelist() {
  const { data, isLoading } = useListSafelist();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [isAddOpen, setIsAddOpen] = useState(false);

  const createMutation = useAddToSafelist({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListSafelistQueryKey() });
        setIsAddOpen(false);
        toast({ title: "Safelist entry added", className: "bg-emerald-500/10 text-emerald-500 border-emerald-500/20" });
      }
    }
  });

  const deleteMutation = useDeleteSafelistEntry({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListSafelistQueryKey() });
        toast({ title: "Entry removed from safelist" });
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
        description: fd.get("description") as string,
        addedBy: "Admin Analyst", // Usually from auth context
      }
    });
  };

  return (
    <Layout>
      <PageHeader title="Safe List" description="IPs and domains exempted from dynamic blocking.">
        <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
          <DialogTrigger asChild>
            <Button className="bg-emerald-500 hover:bg-emerald-600 text-white shadow-[0_0_15px_hsl(142,71%,45%/0.3)]">
              <Plus className="w-4 h-4 mr-2" /> Add Exemption
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[425px] border-border bg-card">
            <DialogHeader>
              <DialogTitle>Add to Safe List</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleCreate} className="space-y-4 mt-4">
              <div className="space-y-2">
                <Label htmlFor="value">Value (IP, CIDR, or Domain)</Label>
                <Input id="value" name="value" placeholder="e.g., 10.0.0.0/8" required className="font-mono bg-background" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="type">Type</Label>
                <select 
                  id="type" 
                  name="type" 
                  required
                  className="flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                >
                  <option value="ip">IP Address</option>
                  <option value="cidr">CIDR Range</option>
                  <option value="domain">Domain Name</option>
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="description">Business Justification</Label>
                <Input id="description" name="description" placeholder="e.g., Internal Corporate VPN" required className="bg-background" />
              </div>
              <div className="pt-4 flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setIsAddOpen(false)}>Cancel</Button>
                <Button type="submit" className="bg-emerald-500 hover:bg-emerald-600 text-white" disabled={createMutation.isPending}>
                  {createMutation.isPending ? "Adding..." : "Confirm Exemption"}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </PageHeader>

      <Card className="bg-card/40 backdrop-blur border-border/50 overflow-hidden">
        <CardContent className="p-0">
          <Table>
            <TableHeader className="bg-secondary/50">
              <TableRow className="border-border/50 hover:bg-transparent">
                <TableHead className="font-semibold text-foreground">Protected Value</TableHead>
                <TableHead className="font-semibold text-foreground">Type</TableHead>
                <TableHead className="font-semibold text-foreground">Description</TableHead>
                <TableHead className="font-semibold text-foreground">Added By</TableHead>
                <TableHead className="font-semibold text-foreground">Date</TableHead>
                <TableHead className="w-[80px]"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={6} className="h-24 text-center">Loading safelist...</TableCell></TableRow>
              ) : data?.entries.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-32 text-center text-muted-foreground flex flex-col items-center justify-center border-b-0">
                    <ShieldCheck className="w-8 h-8 text-muted-foreground/30 mb-2" />
                    Safe list is empty.
                  </TableCell>
                </TableRow>
              ) : (
                data?.entries.map((entry) => (
                  <TableRow key={entry.id} className="border-border/50 hover:bg-white/[0.02]">
                    <TableCell className="font-mono font-bold text-emerald-500 flex items-center gap-2">
                      <CheckCircle className="w-4 h-4" />
                      {entry.value}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="uppercase text-[10px] tracking-wider border-border">
                        {entry.type}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">{entry.description}</TableCell>
                    <TableCell className="text-sm">{entry.addedBy}</TableCell>
                    <TableCell className="text-sm font-mono text-muted-foreground">
                      {format(new Date(entry.createdAt), "yyyy-MM-dd")}
                    </TableCell>
                    <TableCell>
                      <Button 
                        variant="ghost" 
                        size="icon" 
                        className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                        onClick={() => {
                          if (confirm('Remove this exemption? Traffic from this origin will be subject to blocks again.')) {
                            deleteMutation.mutate({ id: entry.id });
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
        </CardContent>
      </Card>
    </Layout>
  );
}
