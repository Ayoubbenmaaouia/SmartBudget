import { Link } from 'expo-router';
import { useRef, useState } from 'react';
import type { TextInputInstance } from 'react-native';

import { AuthScreen, FormError } from '@/components/auth-screen';
import { Button } from '@/components/button';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { useAuth } from '@/context/auth';
import { ApiError } from '@/lib/api';
import { validateEmail, validatePassword } from '@/lib/validation';

type Errors = { fullName?: string; email?: string; password?: string; confirm?: string };

export default function RegisterScreen() {
  const { signUp } = useAuth();
  const emailRef = useRef<TextInputInstance>(null);
  const passwordRef = useRef<TextInputInstance>(null);
  const confirmRef = useRef<TextInputInstance>(null);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit() {
    const next: Errors = {
      fullName: fullName.trim().length < 2 ? 'Le nom est obligatoire.' : undefined,
      email: validateEmail(email),
      password: validatePassword(password),
      confirm: confirm !== password ? 'Les mots de passe ne correspondent pas.' : undefined,
    };
    setErrors(next);
    setFormError(null);
    if (Object.values(next).some(Boolean)) return;

    setSubmitting(true);
    try {
      await signUp({ full_name: fullName.trim(), email: email.trim(), password });
    } catch (e) {
      setFormError(e instanceof ApiError ? e.message : 'Une erreur est survenue.');
      setSubmitting(false);
    }
  }

  return (
    <AuthScreen title="Créer un compte" subtitle="Gérez et comprenez votre budget en dinars.">
      <TextField
        label="Nom complet"
        value={fullName}
        onChangeText={setFullName}
        error={errors.fullName}
        placeholder="Prénom Nom"
        autoComplete="name"
        textContentType="name"
        returnKeyType="next"
        onSubmitEditing={() => emailRef.current?.focus()}
      />
      <TextField
        ref={emailRef}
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
        placeholder="8 caractères minimum"
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="next"
        onSubmitEditing={() => confirmRef.current?.focus()}
      />
      <TextField
        ref={confirmRef}
        label="Confirmer le mot de passe"
        value={confirm}
        onChangeText={setConfirm}
        error={errors.confirm}
        placeholder="••••••••"
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="go"
        onSubmitEditing={onSubmit}
      />
      <FormError message={formError} />
      <Button title="Créer mon compte" onPress={onSubmit} loading={submitting} />
      <ThemedText type="small" themeColor="textSecondary" style={{ textAlign: 'center' }}>
        Déjà un compte ?{' '}
        <Link href="/login" replace>
          <ThemedText type="smallBold">Se connecter</ThemedText>
        </Link>
      </ThemedText>
    </AuthScreen>
  );
}
