import { MenuPopover } from "@/shared/menu-popover";
import { RefusedButton } from "@/shared/refused-button";
import { CompareItem, CompareItems, CompareRefused } from "@/trip/comparison/compare-menu.style";
import { useCompareMenu } from "@/trip/comparison/use-compare-menu";

/** A button in the tools row opening the usual comparisons, each adding trips built from the one
 * shown, with a copy and a new trip; an item that is off says why under it, or once above them
 * all when five trips are compared. */
export function CompareMenu({
  label,
  full,
  items,
}: {
  label: string;
  full: string | null;
  items: {
    key: string;
    text: string;
    run: () => void;
    /** Whether adding opens the Trips tab, which then takes focus. */
    showsTrips: boolean;
    /** Why it is off, null when it isn't. */
    refused: string | null;
  }[];
}) {
  const menu = useCompareMenu(items, full);
  return (
    <MenuPopover
      label={label}
      icon="rows"
      width="narrow"
      open={menu.open}
      onOpenChange={menu.setOpen}
    >
      {menu.full && <CompareRefused id={menu.full.id}>{menu.full.text}</CompareRefused>}
      <CompareItems>
        {menu.items.map((item) => (
          <CompareItem key={item.key}>
            <RefusedButton refusedId={item.refusedId} onClick={item.run}>
              {item.text}
            </RefusedButton>
            {item.note && <CompareRefused id={item.note.id}>{item.note.text}</CompareRefused>}
          </CompareItem>
        ))}
      </CompareItems>
    </MenuPopover>
  );
}
