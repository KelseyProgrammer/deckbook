import { Container } from "@deckbook/ui";
import { SignUpForm } from "../../components/auth-forms";
import { signupDocuments } from "../../lib/legal-documents";

/* Accounts & Roles (SOW 2.i): CREW / BOAT account creation.
   D-2 checkbox placement lives in the form; footer carries the persistent copy.
   SOW v2 B2: once legal documents are published, agreeing to them is required here. */

export const metadata = { title: "Create an account — DECKBOOK" };

export default async function SignUp({ searchParams }: { searchParams: Promise<{ role?: string }> }) {
  const { role } = await searchParams;
  // SOW v2 B2: the documents a new account must agree to — empty until supplied.
  const legalDocs = signupDocuments().map((d) => ({ key: d.key, title: d.title, path: `/legal/${d.key}` }));
  return (
    <main className="auth">
      <Container>
        <div className="auth__panel">
          <span className="eyebrow">DECKBOOK REGISTRY · NEW ACCOUNT</span>
          <h1 className="auth__title">Join the registry</h1>
          <p className="auth__lede">
            Crew offer services and set their own rates. Boats book them with payment held
            until the trip is done.
          </p>
          <SignUpForm initialRole={role} legalDocs={legalDocs} />
        </div>
      </Container>
    </main>
  );
}
