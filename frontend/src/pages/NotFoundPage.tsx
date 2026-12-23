import { Link, useLocation } from "react-router";

function NotFoundPage() {
    const location = useLocation();

    return (
        <section>
            <h1>Page not found</h1>
            <p role="alert">The requested page does not exist.</p>
            <Link to={`/records${location.search}`}>Back to records</Link>
        </section>
    );
}

export default NotFoundPage;
