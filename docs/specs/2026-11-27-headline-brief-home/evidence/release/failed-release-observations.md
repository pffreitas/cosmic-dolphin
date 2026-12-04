# Release failures and corrections

> Context: **historical** — Dated implementation, review or release evidence; recorded grants and pending states are not new execution instructions.

- Main web deployment46191848951 failed because Docker omitted home-row-cases.json imported by the Home gallery. The one-line COPY input repair at5548e676 preserves all application source. Actual Linux image build, type check and public UI bootstrap now pass.
- First local image attempt compiled but its owned8GiB VM exhausted memory during typechecking, confirmed by kernel OOM. Only the task-owned profile was stopped and increased to16GiB; the same image/source/arguments then passed. Shared eight containers remain unchanged and running. No production build timeout or assertion was weakened.
- Internal iOS/Android scheduling46191848919 passed mobile quality but failed after upload/fingerprint because the Expo Free cloud quota is exhausted untilDec1. No cloud build was created and no subscription purchased. Existing signed local EAS production route produced32 and submitted that exact IPA once.
- An initial font filename check assumed flat original filenames in the IPA. Expo renames asset files. Content-hash lookup across actual packaged fonts verifies all35source fonts, including29frozen Cosmic cuts. Signature, bundle, production environment and338consumed source comparisons pass. This was an invalid inspection assumption, not a missing-font defect.
- Expo doctor reported three pre-existing project checks and11outdated packages. Native archive completed successfully; dependency policy was not changed to mask warnings. Physical/session/spoken accessibility and Android production distribution remain separate evidence limits.
