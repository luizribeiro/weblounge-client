use super::{CommandArgumentKind, CommandArgumentSpec, InputError};
use crate::commands::arguments::{CommandArg, ParseContext, Tokens};
use crate::notify::NotifyLevel;

macro_rules! word_argument {
    ($name:ident, $kind:ident) => {
        #[derive(Clone, Debug, Eq, PartialEq)]
        pub(crate) struct $name(pub(crate) String);
        impl CommandArg for $name {
            const KIND: CommandArgumentKind = CommandArgumentKind::$kind;
            fn parse(tokens: &mut Tokens<'_>, _: &ParseContext<'_>) -> Result<Self, InputError> {
                tokens
                    .word()
                    .map(|value| Self(value.into()))
                    .ok_or(InputError::MissingArgument)
            }
        }
    };
}

word_argument!(Nick, Nick);
word_argument!(Target, Target);
word_argument!(CommandName, CommandName);

/// `/notify`'s level; `None` (written `default`) follows the network.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub(crate) struct NotifyLevelChoice(pub(crate) Option<NotifyLevel>);

impl CommandArg for NotifyLevelChoice {
    const KIND: CommandArgumentKind = CommandArgumentKind::NotifyLevel;
    fn parse(tokens: &mut Tokens<'_>, _: &ParseContext<'_>) -> Result<Self, InputError> {
        let level = match tokens.word().ok_or(InputError::MissingArgument)? {
            "every" => Some(NotifyLevel::Every),
            "mentions" => Some(NotifyLevel::Mentions),
            "nothing" => Some(NotifyLevel::Nothing),
            "default" => None,
            _ => return Err(InputError::NotifyLevel),
        };
        Ok(Self(level))
    }
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub(crate) struct Text(pub(crate) String);

impl CommandArg for Text {
    const KIND: CommandArgumentKind = CommandArgumentKind::Text;
    const CONSUMES_REST: bool = true;
    fn parse(tokens: &mut Tokens<'_>, _: &ParseContext<'_>) -> Result<Self, InputError> {
        tokens
            .text()
            .map(|value| Self(value.into()))
            .ok_or(InputError::MissingArgument)
    }
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub(crate) struct Channel(pub(crate) Option<String>);

impl CommandArg for Channel {
    const KIND: CommandArgumentKind = CommandArgumentKind::Channel;
    fn parse(tokens: &mut Tokens<'_>, context: &ParseContext<'_>) -> Result<Self, InputError> {
        let explicit = tokens.peek().filter(|value| context.names_channel(value));
        Ok(Self(explicit.and_then(|_| tokens.word()).and_then(
            |value| (value != "*").then(|| value.to_owned()),
        )))
    }
    fn spec(name: &str) -> CommandArgumentSpec {
        CommandArgumentSpec {
            name: name.into(),
            kind: Self::KIND,
            required: false,
            rest: false,
        }
    }
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub(crate) struct ChannelList(pub(crate) Vec<String>);

impl CommandArg for ChannelList {
    const KIND: CommandArgumentKind = CommandArgumentKind::ChannelList;
    fn parse(tokens: &mut Tokens<'_>, context: &ParseContext<'_>) -> Result<Self, InputError> {
        let prefix = context.chantypes.chars().next().unwrap_or('#');
        comma_list(tokens).map(|values| {
            Self(
                values
                    .into_iter()
                    .map(|value| {
                        if value.starts_with(|first| context.chantypes.contains(first)) {
                            value
                        } else {
                            format!("{prefix}{value}")
                        }
                    })
                    .collect(),
            )
        })
    }
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub(crate) struct NickList(pub(crate) Vec<String>);

impl CommandArg for NickList {
    const KIND: CommandArgumentKind = CommandArgumentKind::NickList;
    const CONSUMES_REST: bool = true;
    fn parse(tokens: &mut Tokens<'_>, _: &ParseContext<'_>) -> Result<Self, InputError> {
        let nicks = tokens
            .text()
            .unwrap_or_default()
            .split(|character: char| character == ',' || character.is_whitespace())
            .filter(|nick| !nick.is_empty())
            .map(str::to_owned)
            .collect::<Vec<_>>();
        (!nicks.is_empty())
            .then_some(Self(nicks))
            .ok_or(InputError::MissingArgument)
    }
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub(crate) struct KeyList(pub(crate) Vec<String>);

impl CommandArg for KeyList {
    const KIND: CommandArgumentKind = CommandArgumentKind::KeyList;
    fn parse(tokens: &mut Tokens<'_>, _: &ParseContext<'_>) -> Result<Self, InputError> {
        comma_list(tokens).map(Self)
    }
}

fn comma_list(tokens: &mut Tokens<'_>) -> Result<Vec<String>, InputError> {
    let values = tokens
        .word()
        .ok_or(InputError::MissingArgument)?
        .split(',')
        .map(str::to_owned)
        .collect::<Vec<_>>();
    (!values.iter().any(String::is_empty))
        .then_some(values)
        .ok_or(InputError::MissingArgument)
}

#[cfg(test)]
mod tests {
    use super::{
        Channel, ChannelList, CommandArg, NickList, NotifyLevelChoice, ParseContext, Text, Tokens,
    };
    use crate::notify::NotifyLevel;

    #[test]
    fn defaults_channel_without_consuming_text() {
        let context = ParseContext { chantypes: "#&" };
        let mut tokens = Tokens::new("reason here");
        assert_eq!(Channel::parse(&mut tokens, &context), Ok(Channel(None)));
        assert_eq!(
            Text::parse(&mut tokens, &context),
            Ok(Text("reason here".into()))
        );
    }

    #[test]
    fn parses_channel_lists_and_adds_the_default_prefix() {
        let context = ParseContext { chantypes: "#&" };
        let mut tokens = Tokens::new("one,&two");
        assert_eq!(
            ChannelList::parse(&mut tokens, &context),
            Ok(ChannelList(vec!["#one".into(), "&two".into()]))
        );
    }

    #[test]
    fn nick_lists_split_on_spaces_and_commas() {
        const _: () = assert!(NickList::CONSUMES_REST);
        let context = ParseContext { chantypes: "#&" };
        assert_eq!(
            NickList::parse(&mut Tokens::new("mel  iris,ana"), &context),
            Ok(NickList(vec!["mel".into(), "iris".into(), "ana".into()]))
        );
        assert_eq!(
            NickList::parse(&mut Tokens::new(" , "), &context),
            Err(super::InputError::MissingArgument)
        );
    }

    #[test]
    fn notify_levels_parse_their_words_and_refuse_others() {
        let context = ParseContext { chantypes: "#&" };
        let parse = |input| NotifyLevelChoice::parse(&mut Tokens::new(input), &context);
        assert_eq!(
            parse("every #ops"),
            Ok(NotifyLevelChoice(Some(NotifyLevel::Every)))
        );
        assert_eq!(
            parse("nothing"),
            Ok(NotifyLevelChoice(Some(NotifyLevel::Nothing)))
        );
        assert_eq!(parse("default"), Ok(NotifyLevelChoice(None)));
        assert_eq!(parse("loud"), Err(super::InputError::NotifyLevel));
        assert_eq!(parse(""), Err(super::InputError::MissingArgument));
    }

    #[test]
    fn text_declares_that_it_consumes_the_rest_of_input() {
        const _: () = assert!(Text::CONSUMES_REST);
        const _: () = assert!(<Option<Text>>::CONSUMES_REST);
        const _: () = assert!(!Channel::CONSUMES_REST);
    }
}
