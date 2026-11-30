import { createFileRoute } from '@tanstack/react-router'
import { LegalPage } from '~/components/LegalPage'

export const Route = createFileRoute('/terms')({
  head: () => ({ meta: [{ title: 'Terms of use · Mona' }] }),
  component: Terms,
})

function Terms() {
  return (
    <LegalPage title="Terms of use" updated="[date]">
      <p>
        These terms are an agreement between you and [legal name of the company] (“we”) about using Mona. By creating an account, you agree to them. Please also read the <a href="/privacy">privacy policy</a>.
      </p>

      <h2>What Mona is, and isn’t</h2>
      <p>
        Mona is a budgeting and record-keeping tool with general information. It is <b>not</b> financial, legal, tax or investment advice, and it doesn’t replace a lawyer, accountant or financial adviser. Numbers in Mona are only as
        accurate as what you enter or import. Please check anything important before relying on it, especially for legal or court matters.
      </p>

      <h2>Ask Mona</h2>
      <p>
        Ask Mona uses artificial intelligence. Its answers can be wrong or incomplete. It never changes your information without your confirmation, and you’re responsible for what you confirm. Fair-use limits apply, and we may
        change them.
      </p>

      <h2>Your account</h2>
      <ul>
        <li>You must be 18 or over and give a real email address.</li>
        <li>Keep your password and authenticator app safe. We recommend two-step sign-in.</li>
        <li>You can delete your account at any time from your Profile.</li>
      </ul>

      <h2>Using Mona fairly</h2>
      <p>
        Please don’t use Mona to break the law, to access anyone else’s information, to harass anyone, or to try to break or overload the service. We may suspend accounts that do. [Add a process for appeals.]
      </p>

      <h2>Your information</h2>
      <p>What you put in Mona stays yours. You give us permission to store and process it only to run Mona for you, as the privacy policy describes.</p>

      <h2>Mona Plus and codes</h2>
      <p>Codes for Mona Plus are given out by us or our partners. Each one has its own length and expiry, can’t be exchanged for money, and may be withdrawn if misused. [Describe what Mona Plus includes.]</p>

      <h2>Availability and changes</h2>
      <p>We work hard to keep Mona running and your information safe, but we can’t promise it will always be available or error-free. We may change or stop features, and we’ll tell you in advance about changes that matter.</p>

      <h2>Liability</h2>
      <p>[To be written by a lawyer for the countries Mona is offered in, including limits of liability and consumer rights that can’t be excluded.]</p>

      <h2>Law and contact</h2>
      <p>
        These terms are governed by the laws of [jurisdiction]. Questions: [support contact email].
      </p>
    </LegalPage>
  )
}
