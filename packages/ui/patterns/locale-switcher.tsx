"use client";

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
  buttonClassName,
}: {
  label: string;
  /** The name of the current language, shown on the button. */
  current: string;
  choices: readonly LocaleChoice[];
  onSelect: (id: string) => void;
  onPrefetch: (href: string) => void;
  /** Extra classes for the trigger button (for example on pages without the app frame styles). */
  buttonClassName?: string | undefined;
}) {
  const prefetchAll = (): void => {
    for (const choice of choices) onPrefetch(choice.href);
  };
  return (
    <MenuTrigger>
      <div onMouseEnter={prefetchAll} onFocus={prefetchAll}>
        <Button
          className={buttonClassName === undefined ? "ui-button" : `ui-button ${buttonClassName}`}
          // The accessible name starts with the visible text (WCAG 2.5.3 label in name).
          aria-label={`${current}, ${label}`}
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
