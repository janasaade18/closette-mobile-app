import { StyleSheet, Text, TouchableOpacity } from 'react-native';

import { Colors, Typeface } from '../../constants/theme';

interface PrimaryButtonProps {
  title: string;
  onPress: () => void;
  /** `outline` is for navy screens, `outlineNavy` for light ones. */
  tone?: 'navy' | 'light' | 'outline' | 'outlineNavy';
  bottomSpacing?: number;
  disabled?: boolean;
}

export default function PrimaryButton({
  title,
  onPress,
  tone = 'navy',
  bottomSpacing = 16,
  disabled = false,
}: PrimaryButtonProps) {
  const light = tone === 'light';
  const outline = tone === 'outline';
  const outlineNavy = tone === 'outlineNavy';

  return (
    <TouchableOpacity
      style={[
        styles.button,
        { marginBottom: bottomSpacing },
        light && styles.lightButton,
        outline && styles.outlineButton,
        outlineNavy && styles.outlineNavyButton,
        disabled && styles.disabledButton,
      ]}
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.85}>
      <Text
        style={[
          styles.text,
          light && styles.lightText,
          outline && styles.outlineText,
          outlineNavy && styles.outlineNavyText,
        ]}>
        {title}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.light.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  lightButton: {
    backgroundColor: Colors.light.onPrimary,
  },
  outlineButton: {
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: Colors.light.outlineOnNavy,
  },
  outlineNavyButton: {
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: Colors.light.outlineBlue,
  },
  disabledButton: {
    opacity: 0.5,
  },
  text: {
    color: Colors.light.onPrimary,
    fontSize: 16,
    fontFamily: Typeface.display,
  },
  lightText: {
    color: Colors.light.primary,
  },
  outlineNavyText: {
    color: Colors.light.primary,
  },
  outlineText: {
    color: Colors.light.onPrimary,
    fontFamily: Typeface.displayMedium,
  },
});
