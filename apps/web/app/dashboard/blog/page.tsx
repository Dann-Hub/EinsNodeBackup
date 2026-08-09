import BlogPanel from '../views/admin/admin-tabs/blog/BlogPanel';

export default function BlogPage() {
    return (
        <div className="text-ink">
            <div className="mb-6">
                <h1 className="font-display text-3xl font-bold tracking-tight text-ink">Blog</h1>
            </div>
            <BlogPanel />
        </div>
    );
}
