'use client';
import { useState } from 'react';
import { login, register, recover, googleLogin } from './actions';

export function AccountForm() {
  const [mode,setMode] = useState<'login'|'register'|'recover'>('login');
  const [email,setEmail] = useState('');
  const [step,setStep] = useState(false);
  const [visible,setVisible] = useState(false);
  function change(next: typeof mode) { setMode(next); setStep(false); setVisible(false); }
  return <div style={{display:'grid',gap:16}}>
    <h1>{mode === 'login' ? 'Welcome back' : mode === 'register' ? 'Create your account' : 'Recover account'}</h1>
    {mode === 'login' ? <p>Don't have an account? <button type="button" onClick={()=>change('register')}>Sign up here</button></p> : <p><button type="button" onClick={()=>change('login')}>Back to sign in</button></p>}
    {!step && mode !== 'recover' ? <form onSubmit={e=>{e.preventDefault();setStep(true);}}>
      <label>Email <input name="email" type="email" value={email} onChange={e=>setEmail(e.target.value)} required autoComplete="email" maxLength={254} placeholder="name@example.com"/></label>
      <button style={{width:'100%'}}>Continue</button>
    </form> : <form action={mode === 'login' ? login : mode === 'register' ? register : recover}>
      <label>Email <input name="email" type="email" value={email} onChange={e=>setEmail(e.target.value)} required autoComplete="email" maxLength={254}/></label>
      {mode !== 'recover' && <>
        <label>Password <input name="password" type={visible?'text':'password'} required autoComplete={mode==='register'?'new-password':'current-password'} minLength={mode==='register'?12:undefined} maxLength={128}/></label>
        <button type="button" aria-pressed={visible} onClick={()=>setVisible(v=>!v)}>{visible?'Hide password':'Show password'}</button>
      </>}
      <button style={{width:'100%'}}>{mode==='login'?'Sign in':mode==='register'?'Register':'Send recovery link'}</button>
    </form>}
    {mode==='login' && <button type="button" onClick={()=>change('recover')}>Forgot password?</button>}
    {mode!=='recover' && <>
      <p style={{textAlign:'center'}}>OR CONTINUE WITH</p>
      <form action={googleLogin}><button style={{width:'100%'}}>Sign in with Google</button></form>
    </>}
  </div>;
}
