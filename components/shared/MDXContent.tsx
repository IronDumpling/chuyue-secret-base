import { compileMDX } from 'next-mdx-remote/rsc'
import remarkGfm from 'remark-gfm'
import rehypeSlug from 'rehype-slug'
import MDXContentImage from '@/components/shared/MDXContentImage'
import { rehypeCollectHeadings, rehypePrefixHeadingIds, type TocHeading } from '@/lib/rehype-collect-headings'

// Default components that can be used in MDX
const components = {
  img: MDXContentImage as React.ComponentType<any>,
}

// Renders the body and, from the same pipeline, lists its headings for the table of
// contents: rehype-slug gives each heading its id and the collector reads those ids back.
// `idPrefix` keeps ids apart when one page renders several bodies (a Project's versions).
export async function renderMDX(
  source: string,
  { idPrefix }: { idPrefix?: string } = {}
): Promise<{ content: React.ReactElement; headings: TocHeading[] }> {
  const headings: TocHeading[] = []
  const { content } = await compileMDX({
    source,
    components,
    options: {
      mdxOptions: {
        remarkPlugins: [remarkGfm],
        rehypePlugins: [
          rehypeSlug,
          ...(idPrefix ? [[rehypePrefixHeadingIds, idPrefix] as [typeof rehypePrefixHeadingIds, string]] : []),
          [rehypeCollectHeadings, headings],
        ],
      },
    },
  })
  return { content, headings }
}
