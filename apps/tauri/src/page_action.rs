//! Actions the native menu asks the page to run, through the page's allow-listed
//! `weblounge:action` event (design 29 D3). Each action's name doubles as its menu item id.

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PageAction {
    OpenSettings,
    CloseConversation,
    NextBuffer,
    PreviousBuffer,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum MenuRun {
    ShowWindowThenRun,
    Run,
    Skip,
}

impl PageAction {
    pub const ALL: [Self; 4] = [
        Self::OpenSettings,
        Self::CloseConversation,
        Self::NextBuffer,
        Self::PreviousBuffer,
    ];

    pub const fn name(self) -> &'static str {
        match self {
            Self::OpenSettings => "settings.open",
            Self::CloseConversation => "buffer.close",
            Self::NextBuffer => "buffer.next",
            Self::PreviousBuffer => "buffer.previous",
        }
    }

    pub const fn label(self) -> &'static str {
        match self {
            Self::OpenSettings => "Settings…",
            Self::CloseConversation => "Close Conversation",
            Self::NextBuffer => "Next Conversation",
            Self::PreviousBuffer => "Previous Conversation",
        }
    }

    pub const fn accelerator(self) -> &'static str {
        match self {
            Self::OpenSettings => "CmdOrCtrl+,",
            Self::CloseConversation => "CmdOrCtrl+W",
            Self::NextBuffer => "Ctrl+Tab",
            Self::PreviousBuffer => "Ctrl+Shift+Tab",
        }
    }

    // A conversation the user cannot see must not close behind their back.
    pub const fn menu_run(self, window_visible: bool) -> MenuRun {
        match (self, window_visible) {
            (Self::CloseConversation, true) => MenuRun::Run,
            (Self::CloseConversation, false) => MenuRun::Skip,
            (Self::OpenSettings | Self::NextBuffer | Self::PreviousBuffer, _) => {
                MenuRun::ShowWindowThenRun
            }
        }
    }

    pub fn from_name(name: &str) -> Option<Self> {
        Self::ALL.into_iter().find(|action| action.name() == name)
    }
}

pub fn dispatch_script(action: PageAction) -> String {
    format!(
        "window.dispatchEvent(new CustomEvent(\"weblounge:action\", {{ detail: \"{}\" }}));",
        action.name()
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn opening_settings_dispatches_the_page_contract_event() {
        assert_eq!(
            dispatch_script(PageAction::OpenSettings),
            "window.dispatchEvent(new CustomEvent(\"weblounge:action\", \
             { detail: \"settings.open\" }));"
        );
    }

    #[test]
    fn closing_takes_the_browser_tab_chord() {
        assert_eq!(PageAction::CloseConversation.accelerator(), "CmdOrCtrl+W");
        assert!(
            PageAction::ALL
                .into_iter()
                .filter(|action| action.accelerator() == "CmdOrCtrl+W")
                .eq([PageAction::CloseConversation])
        );
    }

    #[test]
    fn closing_runs_only_in_a_visible_window() {
        assert_eq!(PageAction::CloseConversation.menu_run(true), MenuRun::Run);
        assert_eq!(PageAction::CloseConversation.menu_run(false), MenuRun::Skip);
    }

    #[test]
    fn other_actions_bring_a_hidden_window_back() {
        for action in [
            PageAction::OpenSettings,
            PageAction::NextBuffer,
            PageAction::PreviousBuffer,
        ] {
            for visible in [true, false] {
                assert_eq!(
                    action.menu_run(visible),
                    MenuRun::ShowWindowThenRun,
                    "{action:?}"
                );
            }
        }
    }

    #[test]
    fn menu_ids_resolve_to_their_actions() {
        for action in PageAction::ALL {
            assert_eq!(PageAction::from_name(action.name()), Some(action));
        }
        assert_eq!(
            PageAction::from_name("buffer.next"),
            Some(PageAction::NextBuffer)
        );
        assert_eq!(
            PageAction::from_name("buffer.close"),
            Some(PageAction::CloseConversation)
        );
        assert_eq!(PageAction::from_name("reload"), None);
        assert_eq!(PageAction::from_name("open-at-login"), None);
    }
}
