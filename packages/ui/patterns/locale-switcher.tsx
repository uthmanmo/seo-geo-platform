"use client";

import type { ReactNode } from "react";
import { Button, Menu, MenuItem, MenuTrigger, Popover } from "react-aria-components";

export interface LocaleChoice {
  id: string;
  name: string;
  href: string;
}

export function LocaleMenu({
  label,
  current,
  choices,
  onSelect,
  onPrefetch,
}: {
  label: string;
  current: ReactNode;
  choices: readonly LocaleChoice[];
  onSelect: (id: string) => void;
  onPrefetch: (href: string) => void;
}) {
  const prefetchAll = (): void => {
    for (const choice of choices) onPrefetch(choice.href);
  };
  return (
    <MenuTrigger>
      <div onMouseEnter={prefetchAll} onFocus={prefetchAll}>
        <Button
          className="ui-button"
          aria-label={label}
          onHoverStart={prefetchAll}
          onFocus={prefetchAll}
        >
          {current}
        </Button>
      </div>
      <Popover className="ui-popover">
        <Menu
          aria-label={label}
          onAction={(key) => {
            onSelect(String(key));
          }}
        >
          {choices.map((choice) => (
            <MenuItem
              key={choice.id}
              id={choice.id}
              className="ui-menu-item"
              onHoverStart={() => {
                onPrefetch(choice.href);
              }}
            >
              {choice.name}
            </MenuItem>
          ))}
        </Menu>
      </Popover>
    </MenuTrigger>
  );
}
