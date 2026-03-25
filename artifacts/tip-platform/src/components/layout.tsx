import { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { 
  Activity, 
  Target, 
  CloudDownload, 
  ShieldAlert, 
  CheckCircle, 
  FileText,
  TerminalSquare
} from "lucide-react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: Activity },
  { href: "/indicators", label: "Indicators (IOCs)", icon: Target },
  { href: "/ingestion", label: "OSINT Ingestion", icon: CloudDownload },
  { href: "/enforcement", label: "Policy Enforcement", icon: ShieldAlert },
  { href: "/safelist", label: "Safe List", icon: CheckCircle },
  { href: "/audit", label: "Compliance Audit", icon: FileText },
];

export function Layout({ children }: { children: ReactNode }) {
  const [location] = useLocation();

  return (
    <div className="min-h-screen w-full flex bg-background text-foreground overflow-hidden">
      {/* Sidebar */}
      <aside className="w-64 flex-shrink-0 border-r border-border/50 bg-card/50 backdrop-blur-xl flex flex-col z-20 relative">
        <div className="h-16 flex items-center px-6 border-b border-border/50">
          <div className="flex items-center gap-2 text-primary">
            <TerminalSquare className="w-6 h-6 animate-pulse" />
            <span className="font-bold tracking-wider text-lg uppercase">Sentinel<span className="text-foreground">TIP</span></span>
          </div>
        </div>
        
        <nav className="flex-1 py-6 px-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = location === item.href;
            return (
              <Link key={item.href} href={item.href}>
                <div className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 cursor-pointer group",
                  isActive 
                    ? "bg-primary/10 text-primary shadow-[inset_2px_0_0_0_hsl(var(--primary))]" 
                    : "text-muted-foreground hover:bg-white/5 hover:text-foreground"
                )}>
                  <Icon className={cn("w-5 h-5", isActive ? "text-primary drop-shadow-[0_0_8px_rgba(6,182,212,0.5)]" : "text-muted-foreground group-hover:text-foreground")} />
                  {item.label}
                </div>
              </Link>
            );
          })}
        </nav>
        
        <div className="p-4 border-t border-border/50 text-xs text-muted-foreground/50 font-mono">
          SYSTEM_VER: 2.4.1-STABLE<br/>
          NODE: ALPHA-SEC-01
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden relative z-10">
        <header className="h-16 flex items-center px-8 border-b border-border/50 bg-background/80 backdrop-blur flex-shrink-0 justify-between">
          <div className="flex items-center gap-4">
             {/* Header Content can go here */}
             <div className="px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 text-xs font-mono font-medium flex items-center gap-2">
               <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
               SYSTEM SECURE
             </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="w-8 h-8 rounded-full bg-secondary border border-border flex items-center justify-center text-sm font-bold">
              OP
            </div>
          </div>
        </header>
        <div className="flex-1 overflow-auto p-8">
          <div className="max-w-7xl mx-auto animate-in fade-in duration-500">
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}

export function PageHeader({ title, description, children }: { title: string, description?: string, children?: ReactNode }) {
  return (
    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-foreground">{title}</h1>
        {description && <p className="text-muted-foreground mt-1">{description}</p>}
      </div>
      {children && <div className="flex items-center gap-3">{children}</div>}
    </div>
  );
}
