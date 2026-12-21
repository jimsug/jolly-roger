import type { RefObject } from "react";
import { useState } from "react";
import type { ModalFormHandle } from "../../ModalForm";

// A ref for a ModalForm whose show() works before the form has mounted. The
// puzzle form's lazy tag pickers can suspend the ModalForm, so a show() asked
// for meanwhile (e.g. by the bookmarklet on page load) is held and replayed
// once the form is there. React sets the ref; callers only ever read it.
export default function useDeferredShowRef(): RefObject<ModalFormHandle | null> {
  const [ref] = useState(() => {
    let form: ModalFormHandle | null = null;
    let showPending = false;
    const handle: ModalFormHandle = {
      show: () => {
        if (form) {
          form.show();
        } else {
          showPending = true;
        }
      },
      hide: () => {
        showPending = false;
        form?.hide();
      },
    };
    return {
      get current(): ModalFormHandle | null {
        return handle;
      },
      set current(next: ModalFormHandle | null) {
        form = next;
        if (next && showPending) {
          showPending = false;
          next.show();
        }
      },
    };
  });
  return ref;
}
