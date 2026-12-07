import Link from "next/link";
import { ArrowUpRight, Layers } from "lucide-react";

interface ModulePlaceholderProps {
  number: string;
  eyebrow: string;
  title: string;
  accent: string;
  description: string;
  focus: string;
}

export function ModulePlaceholder({ number, eyebrow, title, accent, description, focus }: ModulePlaceholderProps) {
  return (
    <main className="module-page">
      <div className="eyebrow"><span className="eyebrow-line" /> {eyebrow} <span className="eyebrow-divider">/</span> {number}</div>
      <h1>{title}<br /><em>{accent}</em></h1>
      <p>{description}</p>
      <section className="module-card">
        <span>BUILD SEQUENCE {number} / UPCOMING SURFACE</span>
        <div className="module-card-icon"><Layers size={19} /></div>
        <h2>{focus}</h2>
        <p>This area will use the same registry, evidence rules and shared configuration as Studio. It is intentionally marked as not yet implemented rather than showing placeholder metrics as if they were live.</p>
        <Link className="module-route" href="/studio">Return to Studio <ArrowUpRight size={14} /></Link>
      </section>
    </main>
  );
}
