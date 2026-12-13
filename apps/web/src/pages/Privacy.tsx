import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Mail, ShieldCheck } from 'lucide-react';
import { SectionHeader } from '../components/Common';
import { get } from '../lib/api';

const UPDATED = '13 December 2026';

/** The contact address comes from the server (PRIVACY_CONTACT_EMAIL), not the code. */
function usePrivacyContact() {
  const { data } = useQuery({
    queryKey: ['privacy-contact'],
    queryFn: () => get<{ contact: string | null }>('/privacy'),
    staleTime: Infinity,
  });
  return data?.contact ?? null;
}

function Contact({ contact }: { contact: string | null }) {
  return contact ? (
    <a href={`mailto:${contact}`}>{contact}</a>
  ) : (
    <span>the AVIGEN team (address loading)</span>
  );
}

export default function Privacy() {
  const contact = usePrivacyContact();
  return (
    <div className="page privacy-page">
      <SectionHeader
        eyebrow="Privacy notice"
        title="How AVIGEN handles your data"
        description={`What we collect, why, who helps us run the site, how long we keep it and the rights you have. Last updated ${UPDATED}.`}
      />
      <div className="guide-grid">
        <article className="article-card privacy-article">
          <h2>Who we are</h2>
          <p>
            AVIGEN is run by the AVIGEN team, which decides how your personal data is used (the
            “controller” under data protection law). For anything about your data, write to{' '}
            <Contact contact={contact} />.
          </p>

          <h2>What we collect</h2>
          <ul>
            <li>
              <strong>Your account:</strong> name, e-mail address and password. The password is
              stored only as a one-way scrypt hash; nobody, including staff, can read it.
            </li>
            <li>
              <strong>Your profile (optional):</strong> loft name, location, website, a short bio
              and a profile photo. Your profile photo is visible only to you and AVIGEN staff.
            </li>
            <li>
              <strong>Your records:</strong> birds, photos, collections, breeding pairs, clutches
              and saved pairing calculations. Before a photo is stored, we remove its hidden
              metadata, including the GPS position where it was taken and camera details.
            </li>
            <li>
              <strong>Signed-in devices:</strong> a description of each browser you sign in from and
              when it was last active, so you can see and sign out your devices.
            </li>
            <li>
              <strong>Bird requests:</strong> the bird you ask for and, if you give them, your name
              and e-mail address so staff can reply.
            </li>
            <li>
              <strong>Security information:</strong> to stop password guessing and abuse, we briefly
              count requests per network (IP) address and sign-in failures per account. Our hosting
              provider keeps technical request logs, which include IP addresses, for a limited time.
              Staff actions and staff sign-ins are recorded in an audit log.
            </li>
          </ul>
          <p>
            AVIGEN does not store your conversations with the AI assistant. We do not use
            advertising, analytics or tracking tools, and we never sell personal data.
          </p>

          <h2>Why we use it, and our legal basis</h2>
          <ul>
            <li>
              <strong>To provide your account and the service you asked for</strong> (performance of
              a contract): signing in, keeping your aviary, reviewing and publishing birds you
              submit, answering your bird requests.
            </li>
            <li>
              <strong>To keep AVIGEN secure and reliable</strong> (legitimate interests): rate
              limits, account lockouts, security logs, the audit log and storage limits.
            </li>
            <li>
              <strong>To meet legal obligations</strong>, where they apply.
            </li>
          </ul>

          <h2>What becomes public</h2>
          <p>
            Your aviary is private. A bird becomes public only if you submit it and staff approve
            it. Public bird pages show the bird’s details, pedigree and photos, but{' '}
            <strong>not your name, e-mail address or profile</strong>.
          </p>

          <h2>Who helps us run AVIGEN</h2>
          <p>These service providers process data for us, under their data protection terms:</p>
          <ul>
            <li>
              <strong>Vercel Inc.</strong> hosts the website and the server code (United States).
            </li>
            <li>
              <strong>Neon</strong> hosts the database, including uploaded photos (United States).
            </li>
            <li>
              <strong>Google (Gemini API)</strong> generates the AI assistant’s replies. Messages
              you type into the assistant, and the bird records it looks up, are sent to Google for
              this. Depending on the plan in use, Google may keep them for a time or use them to
              improve its services, so please do not put personal information in your messages.
            </li>
            <li>
              <strong>Have I Been Pwned (Pwned Passwords)</strong> helps us refuse passwords that
              appeared in data breaches. Only the first five characters of a one-way hash of the new
              password are sent. This cannot reveal your password or identify you.
            </li>
          </ul>
          <p>
            Because these providers are in the United States, your data may be transferred outside
            your country. They protect such transfers with the safeguards set out in their data
            protection terms, such as standard contractual clauses.
          </p>

          <h2>How long we keep it</h2>
          <ul>
            <li>Account, profile and records: until you delete your account.</li>
            <li>Sign-ins: each lasts at most 7 days, then it is removed.</li>
            <li>
              Request and sign-in counters: removed when their time window ends (within about a
              day).
            </li>
            <li>
              Bird requests: kept while they are handled and as a record afterwards. If you delete
              your account, your name and e-mail address are removed from them.
            </li>
            <li>
              Birds that staff have published stay in the public directory after you delete your
              account, without any link to you, so other breeders’ pedigrees stay complete.
            </li>
            <li>
              Our database provider keeps short-term backups for recovery, which expire on their
              own.
            </li>
          </ul>

          <h2>Your rights</h2>
          <ul>
            <li>
              <strong>See and take your data:</strong> download everything as a file from{' '}
              <Link to="/account?tab=account">Account → Email &amp; data</Link>.
            </li>
            <li>
              <strong>Correct it:</strong> edit your profile and records at any time.
            </li>
            <li>
              <strong>Delete it:</strong> delete your account from the same page. Your private
              birds, photos, collections, pairs, calculations and sign-ins are erased.
            </li>
            <li>
              <strong>Object or ask us to restrict use</strong>, or ask anything else about your
              data, by writing to <Contact contact={contact} />. We reply within one month.
            </li>
            <li>
              <strong>Complain</strong> to the data protection authority where you live if you are
              unhappy with how we handled your data.
            </li>
          </ul>

          <h2>Cookies and browser storage</h2>
          <p>
            AVIGEN sets one cookie, <code>avigen_session</code>, only when you sign in. It keeps you
            signed in and is essential for the site to work, so no consent banner is needed. Your
            light or dark theme choice is saved in your browser’s storage and never sent to us.
          </p>

          <h2>Security</h2>
          <p>
            Connections are encrypted (HTTPS), passwords are hashed, access to every record is
            checked on the server, and photo metadata is removed. If you find a security problem,
            please tell us privately at <Contact contact={contact} />.
          </p>

          <h2>Children</h2>
          <p>
            AVIGEN is not meant for children. Do not create an account if you are under 16 (or under
            the age of digital consent where you live).
          </p>

          <h2>Changes to this notice</h2>
          <p>
            If we change how we use personal data, we will update this page and its date. For
            significant changes, we will also announce them on the site.
          </p>
        </article>
        <aside className="profile-sidebar">
          <div className="sidebar-card">
            <h3>
              <ShieldCheck size={18} /> In short
            </h3>
            <ul className="privacy-summary">
              <li>Your aviary is private until you choose to publish a bird.</li>
              <li>Public birds never show your name or contact details.</li>
              <li>Photo location data is removed before storage.</li>
              <li>No ads, analytics or tracking. We never sell data.</li>
              <li>Download or delete your data yourself, at any time.</li>
            </ul>
          </div>
          <div className="sidebar-card">
            <h3>
              <Mail size={18} /> Contact
            </h3>
            <p>
              Privacy questions and requests: <Contact contact={contact} />
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
