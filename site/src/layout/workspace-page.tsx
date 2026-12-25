import type { ReactNode } from "react";
import { ViewSwitcher } from "@/layout/view-switcher";
import type { SiteView } from "@/layout/view-switcher.helpers";
import {
  WorkspaceHeader,
  WorkspaceLayout,
  WorkspaceSubtitle,
  WorkspaceTitle,
  WorkspaceTitleBlock,
} from "@/layout/workspace-page.style";

/** One of the site's views: its title and the links to the other views, above `children`. */
export function WorkspacePage({
  view,
  title,
  subtitle,
  children,
}: {
  view: SiteView;
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <WorkspaceLayout>
      <WorkspaceHeader>
        <WorkspaceTitleBlock>
          <WorkspaceTitle>{title}</WorkspaceTitle>
          <WorkspaceSubtitle>{subtitle}</WorkspaceSubtitle>
        </WorkspaceTitleBlock>
        <ViewSwitcher view={view} />
      </WorkspaceHeader>
      {children}
    </WorkspaceLayout>
  );
}
