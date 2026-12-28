import { Link } from 'expo-router';
import { useRef, useState } from 'react';
import type { TextInputInstance } from 'react-native';

import { AuthScreen, FormError } from '@/components/auth-screen';
import { Button } from '@/components/button';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { useAuth } from '@/context/auth';
import { ApiError } from '@/lib/api';
import { validateEmail } from '@/lib/validation';

export default function LoginScreen() {
  const { signIn } = useAuth();
  const passwordRef = useRef<TextInputInstance>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit() {
    const next = {
      email: validateEmail(email),
      password: password ? undefined : 'Le mot de passe est obligatoire.',
    };
    setErrors(next);
    setFormError(null);
    if (next.email || next.password) return;

    setSubmitting(true);
    try {
      await signIn({ email: email.trim(), password });
      // The root layout's guard switches to the tabs automatically.
    } catch (e) {
      setFormError(e instanceof ApiError ? e.message : 'Une erreur est survenue.');
      setSubmitting(false);
    }
  }

  return (
    <AuthScreen title="Connexion" subtitle="Content de vous revoir !">
      <TextField
        label="E-mail"
        value={email}
        onChangeText={setEmail}
        error={errors.email}
        placeholder="vous@exemple.com"
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
      />
      <TextField
        ref={passwordRef}
        label="Mot de passe"
        value={password}
        onChangeText={setPassword}
        error={errors.password}
        placeholder="••••••••"
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={onSubmit}
      />
      <FormError message={formError} />
      <Button title="Se connecter" onPress={onSubmit} loading={submitting} />
      <ThemedText type="small" themeColor="textSecondary" style={{ textAlign: 'center' }}>
        Pas encore de compte ?{' '}
        <Link href="/register" replace>
          <ThemedText type="smallBold">Créer un compte</ThemedText>
        </Link>
      </ThemedText>
    </AuthScreen>
  );
}
