import { Title } from "@solidjs/meta";
import OrgIconSettings from "../components/OrgIconSettings";

export default function OrgIconsPage() {
  return (
    <>
      <Title>Organization Icons — PackageHub</Title>
      <h1>Organization icons</h1>
      <p>
        Configure the official resource PackageHub passively caches for your organization’s packages (displayed in the top-right corner of every library card).
      </p>
      <OrgIconSettings />
    </>
  );
}
