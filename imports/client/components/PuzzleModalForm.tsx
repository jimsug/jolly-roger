import React, {
  Suspense,
  useCallback,
  useEffect,
  useImperativeHandle,
} from "react";
import type { PuzzleType } from "../../lib/models/Puzzles";
import type { TagType } from "../../lib/models/Tags";
import type { PuzzleModalFormPrefill } from "./fork/puzzleForm";
import {
  useDeferredShowRef,
  useForkPuzzleForm as usePuzzleForm,
} from "./fork/puzzleForm";
import Loading from "./Loading";
import ModalForm from "./ModalForm";
import type { PuzzleModalFormSubmitPayload } from "./PuzzleFormHelpers";

export type { PuzzleModalFormSubmitPayload };

export type PuzzleModalFormHandle = {
  reset: () => void;
  show: (prefill?: PuzzleModalFormPrefill) => void;
};

export interface PuzzleModalFormProps {
  huntId: string;
  puzzle?: PuzzleType;
  // All known tags for this hunt
  tags: TagType[];
  onSubmit: (
    payload: PuzzleModalFormSubmitPayload,
    callback: (error?: Error) => void,
  ) => void;
  showOnMount?: boolean;
  ref?: React.Ref<PuzzleModalFormHandle>;
}

const PuzzleModalForm = ({
  huntId,
  puzzle,
  tags,
  onSubmit,
  showOnMount,
  ref,
}: PuzzleModalFormProps) => {
  const formRef = useDeferredShowRef();
  const { title, fields, submit, reset, disabled, prime } = usePuzzleForm({
    huntId,
    tags,
    onSubmit,
    puzzle,
  });

  const show = useCallback(
    (prefill?: PuzzleModalFormPrefill) => {
      prime(prefill);
      formRef.current?.show();
    },
    [prime, formRef],
  );

  useImperativeHandle(ref, () => ({
    show,
    reset,
  }));

  // Open via formRef rather than show, which changes whenever the hunt's tags
  // do and would reopen the form each time
  useEffect(() => {
    if (showOnMount) {
      formRef.current?.show();
    }
  }, [showOnMount, formRef]);

  return (
    <Suspense
      fallback={
        <div>
          <Loading />
        </div>
      }
    >
      <ModalForm
        ref={formRef}
        title={title}
        onSubmit={submit}
        submitDisabled={disabled}
        submitting={disabled}
      >
        {fields}
      </ModalForm>
    </Suspense>
  );
};

export default PuzzleModalForm;
