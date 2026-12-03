import { Link } from "react-router";
import { Compass } from "lucide-react";
import { Empty } from "../components/ui";

export default function NotFoundPage() {
  return (
    <div className="container" style={{ paddingTop: 64 }}>
      <Empty
        icon={<Compass />}
        title="This page took a wrong turn"
        action={
          <Link to="/" className="btn btn-primary">
            Back to search
          </Link>
        }
      >
        The page you're looking for doesn't exist or has moved.
      </Empty>
    </div>
  );
}
