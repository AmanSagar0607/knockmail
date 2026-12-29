import { EnvelopeCanvas } from "./envelope-canvas";

export function MailStack({ number, title }: { number: string; title: string }) {
  return <span className="mail-stack" aria-hidden="true">
    <EnvelopeCanvas number={number} title={title} />
    <PaperEnvelope number={number} title={title} />
  </span>;
}

export function PaperEnvelope({ number, title }: { number: string; title: string }) {
  return <span className="mail-paper" data-letter={number}>
      <span className="mail-imprint">knockmail.</span>
      <svg className="mail-postmark" viewBox="0 0 110 42" fill="none" stroke="currentColor">
        <circle cx="22" cy="21" r="19" /><circle cx="22" cy="21" r="15" />
        {[12, 17, 22, 27, 32].map(y => <path key={y} d={`M32 ${y} q10 -5 20 0 t20 0 t20 0 t20 0`} />)}
      </svg>
      <span className="mail-stamp">{number}</span>
      <span className="mail-hand">{title}</span>
    </span>;
}
