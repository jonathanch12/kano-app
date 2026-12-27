"use client";

import { X } from "lucide-react";
import { BaseButton } from "@/components/shared/BaseButton";
import { MAX_ASSIGNEES, toggleAssignee } from "@/lib/assignees";
import type { AssigneeRef, Member } from "@/lib/types";

export interface AssigneeMultiSelectProps {
  options: Member[];
  selected: string[];
  onChange: (ids: string[]) => void;
  disabled: boolean;
  idPrefix: string;
  assignees?: AssigneeRef[];
}

/** Multi-select fieldset of board members with selected chips and a 10-assignee limit. */
export function AssigneeMultiSelect({
  options,
  selected,
  onChange,
  disabled,
  idPrefix,
  assignees = [],
}: AssigneeMultiSelectProps) {
  const atLimit = selected.length >= MAX_ASSIGNEES;
  const nameById = new Map<string, string>();
  for (const a of assignees) {
    nameById.set(a.user_id, a.name);
  }
  for (const m of options) {
    nameById.set(m.user_id, m.name);
  }

  return (
    <fieldset disabled={disabled} className="min-w-0">
      <legend className="block text-sm font-medium text-ink mb-2">
        Assignees
      </legend>

      {selected.length > 0 ? (
        <ul className="flex flex-wrap gap-2 mb-2">
          {selected.map((id) => {
            const name = nameById.get(id) ?? id;
            return (
              <li
                key={id}
                className="inline-flex items-center gap-1 rounded-full bg-cedar-soft text-ink border border-cedar/25 pl-3 pr-1 py-0.5 text-xs font-medium"
              >
                <span className="truncate max-w-[160px]">{name}</span>
                <BaseButton
                  type="button"
                  variant="ghost"
                  disabled={disabled}
                  aria-label={`Remove ${name}`}
                  onClick={() => onChange(toggleAssignee(selected, id))}
                  className="!min-h-[28px] !min-w-[28px] !px-1 !py-1 rounded-full text-primary-700 hover:bg-primary-100"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </BaseButton>
              </li>
            );
          })}
        </ul>
      ) : null}

      {atLimit ? (
        <p role="status" className="text-xs text-ink-muted mb-2">
          Limit of 10 assignees reached
        </p>
      ) : null}

      <div className="max-h-40 overflow-y-auto rounded-2xl border border-line-strong bg-surface p-2 flex flex-col gap-1">
        {options.map((member) => {
          const isChecked = selected.includes(member.user_id);
          const inputId = `${idPrefix}-assignee-${member.user_id}`;
          return (
            <label
              key={member.user_id}
              htmlFor={inputId}
              className="flex items-center gap-2 min-h-[36px] px-2.5 py-1 rounded-xl text-sm text-ink hover:bg-sunken cursor-pointer transition-colors duration-150"
            >
              <input
                id={inputId}
                type="checkbox"
                checked={isChecked}
                disabled={atLimit && !isChecked}
                onChange={() => onChange(toggleAssignee(selected, member.user_id))}
                className="h-4 w-4 rounded-sm border border-line-strong accent-[var(--accent-cedar)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cedar disabled:cursor-not-allowed"
              />
              <span className="truncate">{member.name}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
