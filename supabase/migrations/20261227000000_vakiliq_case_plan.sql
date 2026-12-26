-- Case plan: cross-examination and legal opinion are counted with the other AI drafts, under their own names.
alter table private.ai_runs drop constraint ai_runs_kind_check;
alter table private.ai_runs add constraint ai_runs_kind_check check (kind in ('case', 'reply', 'plaint', 'application', 'written', 'cross', 'opinion'));
