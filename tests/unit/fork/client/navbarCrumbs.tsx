import { cleanup, render, screen, within } from "@testing-library/react";
import { assert } from "chai";
import { useForkCrumbs } from "../../../../imports/client/components/fork/navbar/NavbarExtras";
import {
  BreadcrumbsProvider,
  useBreadcrumb,
  useBreadcrumbItems,
} from "../../../../imports/client/hooks/breadcrumb";

const Crumb = ({ path, title }: { path: string; title: string }) => {
  useBreadcrumb({ path, title });
  return null;
};

// Renders the crumbs as App's navbar reads them
const CrumbList = () => {
  const crumbs = useForkCrumbs(useBreadcrumbItems());
  return (
    <ol>
      {crumbs.map((crumb) => (
        <li key={crumb.id}>{crumb.title}</li>
      ))}
    </ol>
  );
};

describe("navbar crumbs", function () {
  afterEach(function () {
    cleanup();
  });

  it("show the hunt list's crumb as a house named for tooltips and screen readers", function () {
    render(
      <BreadcrumbsProvider>
        <CrumbList />
        <Crumb path="/hunts/abc" title="Some hunt" />
        <Crumb path="/hunts" title="Hunts" />
      </BreadcrumbsProvider>,
    );
    const items = screen.getAllByRole("listitem");
    assert.lengthOf(items, 2);
    assert.exists(within(items[0]!).getByTitle("List of hunts"));
    assert.exists(items[0]!.querySelector("svg"));
    assert.equal(items[0]!.textContent, "List of hunts");
    assert.equal(items[1]!.textContent, "Some hunt");
    assert.isNull(within(items[1]!).queryByTitle("List of hunts"));
  });

  it("drop a crumb when its page unmounts", function () {
    const { rerender } = render(
      <BreadcrumbsProvider>
        <CrumbList />
        <Crumb path="/hunts/abc" title="Some hunt" />
        <Crumb path="/hunts/abc/puzzles" title="Puzzles" />
      </BreadcrumbsProvider>,
    );
    assert.lengthOf(screen.getAllByRole("listitem"), 2);

    rerender(
      <BreadcrumbsProvider>
        <CrumbList />
        <Crumb path="/hunts/abc" title="Some hunt" />
      </BreadcrumbsProvider>,
    );
    assert.equal(screen.getByRole("listitem").textContent, "Some hunt");
  });
});
