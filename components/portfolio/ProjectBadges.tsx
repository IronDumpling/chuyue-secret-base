// A Project's tags, shown after the date on its page (and on each chapter of a Work).
export default function ProjectBadges({ tags }: { tags?: string[] }) {
  if (!tags || tags.length === 0) return null
  return (
    <div className="flex flex-wrap gap-2">
      {tags.map((tag, index) => (
        <span
          key={index}
          className="px-3 py-1 text-sm bg-primary-100 dark:bg-primary-900/20 text-primary-700 dark:text-primary-300 rounded-full"
        >
          {tag}
        </span>
      ))}
    </div>
  )
}
