import { MailroomCrew } from "./mailroom-crew";

export function DiscoveryIllustration() {
  return <section className="discovery-illustration" aria-label="Illustration of the planned email finder">
    <div className="discovery-flow">
      <div className="discovery-example"><span className="discovery-label">Name + company</span><span className="discovery-person">Alex Rivera</span><span className="discovery-company">Example Co.</span></div>
      <div className="discovery-crew"><span className="discovery-arrow discovery-arrow-left" aria-hidden="true">→</span><MailroomCrew /><span className="discovery-arrow discovery-arrow-right" aria-hidden="true">→</span></div>
      <div className="discovery-example discovery-output"><span className="discovery-label">Work email</span><span className="discovery-email">alex@<wbr />example.com</span><span className="discovery-company">Fictional example</span></div>
    </div>
  </section>;
}
