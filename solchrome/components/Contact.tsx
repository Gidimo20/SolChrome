export default function Contact() {
  const email = process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim();
  return email ? <p>Questions, privacy and removal requests: <a href={'mailto:' + email}>{email}</a></p>
    : <p className="warn">A contact address has not been added yet.</p>;
}
