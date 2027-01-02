import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { useFloatingMenu } from "@/shared/lib";
import "./AccountMenu.css";

interface AccountMenuProps {
  email: string;
  onLogout: () => void;
  pending: boolean;
}

// Первая буква email в рукописном кружке; email и выход — в выпадающем меню,
// которое закрывается кликом мимо или Escape.
export function AccountMenu({ email, onLogout, pending }: AccountMenuProps) {
  const [open, setOpen] = useState(false);
  const {
    refs: { setReference, setFloating },
    floatingStyles,
  } = useFloatingMenu({
    open,
    onOpenChange: setOpen,
    placement: "bottom-end",
    gap: 8,
  });

  return (
    <>
      <button
        type="button"
        ref={setReference}
        className="account__toggle"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="аккаунт"
      >
        <svg className="account__ring" viewBox="0 0 32 32" aria-hidden="true">
          <path d="M15.6 3.6c6.9-.5 12.6 4.5 12.6 11.6 0 7-5.6 12.6-12.6 12.3C9 27.2 4 22 4.1 15.6 4.3 9.3 9.2 4 15.6 3.6z" />
        </svg>
        <span className="account__initial" aria-hidden="true">
          {email.charAt(0)}
        </span>
      </button>
      {open && (
        <div ref={setFloating} style={floatingStyles} className="account__menu">
          <p className="account__email">{email}</p>
          <Link to="/settings" className="account__link" onClick={() => setOpen(false)}>
            Сменить пароль
          </Link>
          <button
            type="button"
            className="account__logout"
            onClick={() => {
              setOpen(false);
              onLogout();
            }}
            disabled={pending}
          >
            Выйти
          </button>
        </div>
      )}
    </>
  );
}
