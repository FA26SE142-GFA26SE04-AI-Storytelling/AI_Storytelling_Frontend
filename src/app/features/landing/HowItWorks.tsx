import { ChartColumnIncreasing, Check, Heart, Lightbulb, MessageCircle, PenLine, ShieldCheck, Star, Volume2 } from "lucide-react";
import Frog from "@/app/components/brand/Frog";
import Lotus from "@/app/components/brand/Lotus";
import SafeImage from "@/app/components/SafeImage";
import { STEPS, type StepId } from "./landingContent";

const ART: Record<StepId, React.ReactNode> = {
  idea: <><span className="ld-pad" /><Frog size={170} mood="think" /><i className="ld-tile is-gold"><Lightbulb /></i><i className="ld-tile is-sky"><PenLine /></i></>,
  approve: <><span className="ld-disc"><ShieldCheck /></span><i className="ld-tile is-mint"><Check /></i><Lotus size={84} className="ld-art-lotus" /></>,
  media: <><SafeImage src="/landing-storybooks.webp" alt="" loading="lazy" className="ld-books" /><i className="ld-tile is-sky"><Volume2 /></i></>,
  read: <><span className="ld-pad" /><Frog size={170} mood="happy" /><i className="ld-tile is-lotus"><MessageCircle /></i><i className="ld-tile is-gold"><Star /></i></>,
  results: <><span className="ld-disc is-gold"><ChartColumnIncreasing /></span><i className="ld-tile is-lotus"><Heart /></i><Lotus size={84} className="ld-art-lotus" /></>,
};

/** Hành trình một câu chuyện: các bước so le hai bên một đường nối, đường vẽ dài theo chỗ đang lăn tới. */
export default function HowItWorks() {
  return (
    <ol className="ld-path">
      {STEPS.map((s, i) => (
        <li key={s.id} className="ld-step">
          <div className="ld-art ld-float" aria-hidden="true">{ART[s.id]}</div>
          <span className="ld-dot display ld-float" aria-hidden="true">{i + 1}</span>
          <div className="ld-card ld-float">
            <h3 className="display">{s.title}</h3>
            <p>{s.text}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
