// Login.jsx — W1 (A2 wireframes): clear states for every unhappy path, no raw technical errors
import { useState, useEffect, useRef } from 'react'
import PropTypes from 'prop-types'
import {
  Box,
  Button,
  Flex,
  FormControl,
  FormErrorMessage,
  FormHelperText,
  FormLabel,
  Heading,
  HStack,
  Image,
  Input,
  InputGroup,
  InputRightElement,
  Link,
  PinInput,
  PinInputField,
  Stack,
  Text,
  useToast,
  Icon,
  Divider,
  SimpleGrid,
} from '@chakra-ui/react'
import { useNavigate, useLocation } from 'react-router-dom'
import QRCode from 'qrcode'
import {
  ExclamationTriangleIcon,
  ExclamationCircleIcon,
  ArrowPathIcon,
  ClockIcon,
  BookOpenIcon,
  ChartBarIcon,
  LockClosedIcon,
} from '@heroicons/react/24/outline'
import { authService } from '../services/authService'
import { CONTACT_LINE } from '../config/http'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

const isServerProblem = (err) => !err?.status || err.status >= 500 || err.code === 'NOT_JSON' || err.code === 'NETWORK'

function Notice({ tone = 'error', title, children, action }) {
  const palette =
    tone === 'server'
      ? { bg: 'gold.50', border: 'gold.200', icon: ExclamationTriangleIcon, color: 'gold.700' }
      : tone === 'info'
        ? { bg: 'brand.50', border: 'brand.100', icon: ExclamationCircleIcon, color: 'brand.700' }
        : { bg: 'red.50', border: 'red.100', icon: ExclamationCircleIcon, color: 'red.600' }
  return (
    <Box bg={palette.bg} border="1px solid" borderColor={palette.border} borderRadius="12px" p={3.5} role="alert">
      <HStack align="start" spacing={3}>
        <Icon as={palette.icon} boxSize={5} color={palette.color} mt="1px" flexShrink={0} />
        <Box flex="1" fontSize="sm">
          {title && (
            <Text fontWeight={600} color="ink.800">
              {title}
            </Text>
          )}
          <Text color="ink.600">{children}</Text>
          {action && <Box mt={2}>{action}</Box>}
        </Box>
      </HStack>
    </Box>
  )
}

function PasswordInput({ value, onChange, placeholder, autoComplete, onCapsChange, id }) {
  const [show, setShow] = useState(false)
  const handleKey = (e) => {
    if (typeof e.getModifierState === 'function') onCapsChange?.(e.getModifierState('CapsLock'))
  }
  return (
    <InputGroup size="lg">
      <Input
        id={id}
        type={show ? 'text' : 'password'}
        value={value}
        onChange={onChange}
        onKeyDown={handleKey}
        onKeyUp={handleKey}
        placeholder={placeholder}
        autoComplete={autoComplete}
        pr="4.5rem"
      />
      <InputRightElement width="4.5rem">
        <Button h="1.9rem" size="sm" variant="ghost" colorScheme="gray" onClick={() => setShow((s) => !s)}>
          {show ? 'Hide' : 'Show'}
        </Button>
      </InputRightElement>
    </InputGroup>
  )
}

function CodeInput({ value, onChange, length = 6, alphanumeric = false }) {
  return (
    <HStack justify="center" spacing={2}>
      <PinInput
        size="lg"
        value={value}
        onChange={onChange}
        type={alphanumeric ? 'alphanumeric' : 'number'}
        otp
        autoFocus
        focusBorderColor="brand.500"
      >
        {Array.from({ length }).map((_, i) => (
          <PinInputField key={i} borderRadius="10px" bg="white" />
        ))}
      </PinInput>
    </HStack>
  )
}

Notice.propTypes = {
  tone: PropTypes.oneOf(['error', 'server', 'info']),
  title: PropTypes.node,
  children: PropTypes.node,
  action: PropTypes.node,
}
PasswordInput.propTypes = {
  value: PropTypes.string.isRequired,
  onChange: PropTypes.func.isRequired,
  placeholder: PropTypes.string,
  autoComplete: PropTypes.string,
  onCapsChange: PropTypes.func,
  id: PropTypes.string,
}
CodeInput.propTypes = {
  value: PropTypes.string.isRequired,
  onChange: PropTypes.func.isRequired,
  length: PropTypes.number,
  alphanumeric: PropTypes.bool,
}

function BrandPanel() {
  const facts = [
    { icon: ChartBarIcon, title: 'Live footfall', text: 'Who is in the library right now, updated every 30 seconds' },
    { icon: BookOpenIcon, title: 'Collection & circulation', text: '55,000+ volumes and monthly usage in one place' },
    { icon: ClockIcon, title: 'Open 9 AM – 1 AM', text: 'Every day, except university holidays' },
  ]
  return (
    <Flex
      display={{ base: 'none', lg: 'flex' }}
      direction="column"
      justify="space-between"
      flex="1"
      p={12}
      color="white"
      position="relative"
      overflow="hidden"
      bgGradient="linear(to-br, #0d302d, #1f6f69 55%, #267871)"
    >
      <Box
        position="absolute"
        right="-120px"
        top="-120px"
        w="420px"
        h="420px"
        borderRadius="full"
        bg="whiteAlpha.100"
        pointerEvents="none"
      />
      <Box
        position="absolute"
        left="-80px"
        bottom="-160px"
        w="360px"
        h="360px"
        borderRadius="full"
        bg="gold.400"
        opacity={0.12}
        pointerEvents="none"
      />
      <HStack spacing={3} position="relative">
        <Box bg="white" borderRadius="12px" p={1.5}>
          <Image src={`${import.meta.env.BASE_URL}Images/FLAME.png`} alt="FLAME University" boxSize="40px" objectFit="contain" />
        </Box>
        <Box lineHeight="1.2">
          <Text fontWeight={700}>FLAME University</Text>
          <Text fontSize="sm" color="whiteAlpha.800">
            Vivekananda Library
          </Text>
        </Box>
      </HStack>

      <Box position="relative" maxW="460px">
        <Heading color="white" size="2xl" lineHeight="1.1" mb={4}>
          Library Analytics
        </Heading>
        <Text fontSize="lg" color="whiteAlpha.800" mb={10}>
          Footfall, collection and usage for the library team — in one clear dashboard.
        </Text>
        <Stack spacing={5}>
          {facts.map((f) => (
            <HStack key={f.title} align="start" spacing={4}>
              <Flex bg="whiteAlpha.200" borderRadius="10px" p={2}>
                <Icon as={f.icon} boxSize={5} />
              </Flex>
              <Box>
                <Text fontWeight={600}>{f.title}</Text>
                <Text fontSize="sm" color="whiteAlpha.800">
                  {f.text}
                </Text>
              </Box>
            </HStack>
          ))}
        </Stack>
      </Box>

      <Text fontSize="xs" color="whiteAlpha.700" position="relative">
        © {new Date().getFullYear()} FLAME University · For library and IT staff
      </Text>
    </Flex>
  )
}

function Login() {
  const navigate = useNavigate()
  const toast = useToast()
  const location = useLocation()
  const qrCanvasRef = useRef(null)

  const [step, setStep] = useState('login') // login | verify | 2fa_setup | 2fa | forgot_email | forgot_code | forgot_2fa | forgot_set
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [twoFACode, setTwoFACode] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [secret, setSecret] = useState('')
  const [userId, setUserId] = useState(null)
  const [resetUserId, setResetUserId] = useState(null)
  const [resetToken, setResetToken] = useState(null)

  const [notice, setNotice] = useState(null) // { tone, title, message, retry }
  const [emailError, setEmailError] = useState('')
  const [capsLock, setCapsLock] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [isProcessing, setIsProcessing] = useState(true)
  const [serverDown, setServerDown] = useState(false)

  // Google sign-in callback lands here with the session in the query string
  useEffect(() => {
    const query = new URLSearchParams(location.search)
    const token = query.get('token')
    const user = query.get('user')
    const expiresAt = query.get('expiresAt')
    const errorMsg = query.get('error')
    if (token && user && expiresAt) {
      localStorage.setItem('token', token)
      localStorage.setItem('user', user)
      localStorage.setItem('expiresAt', expiresAt)
      authService.setAutoLogout()
      toast({ title: 'Signed in', status: 'success', duration: 2500 })
      navigate('/', { replace: true })
      return
    }
    if (errorMsg) {
      setNotice({ tone: 'error', message: decodeURIComponent(errorMsg) })
      navigate('/login', { replace: true })
    }
    setIsProcessing(false)
  }, [location, navigate, toast])

  // Tell people up front if the server is down, before they type a password
  useEffect(() => {
    let cancelled = false
    authService.checkServer().then((r) => {
      if (!cancelled) setServerDown(!r.up)
    })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (step === '2fa_setup' && secret && qrCanvasRef.current) {
      const otpauthUrl = `otpauth://totp/FLAME%20Library%20Analytics:${encodeURIComponent(email)}?secret=${secret}&issuer=FLAME%20Library%20Analytics`
      QRCode.toCanvas(qrCanvasRef.current, otpauthUrl, { width: 180, margin: 1 }, (err) => {
        if (err) console.error('QR Code generation error:', err)
      })
    }
  }, [step, secret, email])

  const goTo = (next) => {
    setNotice(null)
    setStep(next)
  }

  const showError = (err, retry) => {
    if (isServerProblem(err)) {
      setServerDown(true)
      setNotice({ tone: 'server', title: 'Can’t reach the server', message: err.message, retry })
    } else {
      setNotice({ tone: 'error', message: err.message || 'Something went wrong. Please try again.' })
    }
  }

  const finishLogin = () => {
    toast({ title: 'Signed in', status: 'success', duration: 2500 })
    const dest = location.state?.from?.pathname || '/'
    navigate(dest, { replace: true })
  }

  const run = async (fn) => {
    if (isLoading) return // prevents double submit
    setNotice(null)
    setIsLoading(true)
    try {
      await fn()
    } finally {
      setIsLoading(false)
    }
  }

  const handleLogin = (e) => {
    e?.preventDefault()
    const cleaned = email.trim()
    if (!cleaned) return setEmailError('Enter your email address.')
    if (!EMAIL_RE.test(cleaned)) return setEmailError('That doesn’t look like an email. Example: name@flame.edu.in')
    if (!password) return setNotice({ tone: 'error', message: 'Enter your password.' })
    setEmailError('')
    run(async () => {
      try {
        const res = await authService.login(cleaned, password)
        setServerDown(false)
        if (res.message === 'verify') {
          setUserId(res.userId)
          setCode('')
          goTo('verify')
        } else if (res.message === 'redirect') {
          window.location.href = res.url
        } else {
          finishLogin()
        }
      } catch (err) {
        if (!isServerProblem(err) && (err.status === 401 || err.status === 400 || err.status === 404)) {
          // Same message for wrong password and unknown user (no account enumeration)
          setNotice({ tone: 'error', title: 'Incorrect email or password', message: 'Check both and try again, or reset your password.' })
        } else {
          showError(err, handleLogin)
        }
      }
    })
  }

  const handleVerifyCode = (e) => {
    e?.preventDefault()
    run(async () => {
      try {
        const data = await authService.verifyCode(userId, code)
        if (data.message === '2fa_setup') {
          setSecret(data.secret)
          setTwoFACode('')
          goTo('2fa_setup')
        } else if (data.message === '2fa_required') {
          setTwoFACode('')
          goTo('2fa')
        } else if (data.message === 'success') {
          finishLogin()
        } else {
          setNotice({ tone: 'error', message: data.message || 'Invalid verification code' })
        }
      } catch (err) {
        showError(err)
      }
    })
  }

  const handleResend = () =>
    run(async () => {
      try {
        await authService.resendVerificationCode(userId)
        toast({ title: 'A new code is on its way', status: 'success', duration: 2500 })
      } catch (err) {
        showError(err)
      }
    })

  const handleVerify2FA = (e) => {
    e?.preventDefault()
    run(async () => {
      try {
        const data = await authService.verify2FA(userId, twoFACode)
        if (data.message === 'success') finishLogin()
        else setNotice({ tone: 'error', message: data.message || 'Invalid 2FA code' })
      } catch (err) {
        showError(err)
      }
    })
  }

  const handleGoogle = () =>
    run(async () => {
      try {
        window.location.href = await authService.googleSignIn()
      } catch (err) {
        showError(err)
      }
    })

  const handleForgotSubmit = (e) => {
    e?.preventDefault()
    if (!EMAIL_RE.test(email.trim())) return setEmailError('Enter the email you use to sign in.')
    setEmailError('')
    run(async () => {
      try {
        const data = await authService.forgotPassword(email)
        setResetUserId(data.userId)
        setCode('')
        goTo('forgot_code')
      } catch (err) {
        showError(err)
      }
    })
  }

  const handleVerifyResetCode = (e) => {
    e?.preventDefault()
    run(async () => {
      try {
        const data = await authService.verifyResetCode(email, code)
        if (data.message === '2fa_required') {
          if (data.userId) setResetUserId(data.userId)
          setTwoFACode('')
          goTo('forgot_2fa')
        } else if (data.message === 'proceed_to_reset') {
          setResetToken(data.resetToken)
          goTo('forgot_set')
        }
      } catch (err) {
        showError(err)
      }
    })
  }

  const handleVerifyReset2FA = (e) => {
    e?.preventDefault()
    run(async () => {
      try {
        const data = await authService.verifyReset2FA(resetUserId, twoFACode)
        setResetToken(data.resetToken)
        goTo('forgot_set')
      } catch (err) {
        showError(err)
      }
    })
  }

  const strength = (() => {
    if (!newPassword) return null
    if (newPassword.length < 8) return { label: 'Too short', color: 'red.500', pct: 25 }
    if (/^(?=.*[a-zA-Z])(?=.*\d)(?=.*[^a-zA-Z\d])/.test(newPassword)) return { label: 'Strong', color: 'green.500', pct: 100 }
    if (/^(?=.*[a-zA-Z])(?=.*\d)/.test(newPassword)) return { label: 'Medium', color: 'gold.500', pct: 66 }
    return { label: 'Weak', color: 'red.400', pct: 40 }
  })()

  const handleResetPassword = (e) => {
    e?.preventDefault()
    run(async () => {
      try {
        await authService.resetPassword(resetToken, newPassword)
        toast({ title: 'Password updated. Sign in with your new password.', status: 'success', duration: 3500 })
        setPassword('')
        setCode('')
        setTwoFACode('')
        setNewPassword('')
        setResetUserId(null)
        setResetToken(null)
        goTo('login')
      } catch (err) {
        showError(err)
      }
    })
  }

  if (isProcessing) {
    return (
      <Flex h="100vh" align="center" justify="center">
        <Text color="ink.500">Signing you in…</Text>
      </Flex>
    )
  }

  const titles = {
    login: ['Welcome back', 'Sign in with your FLAME staff account.'],
    verify: ['Check your email', `We sent a 6-character code to ${email.trim()}.`],
    '2fa_setup': ['Set up two-step verification', 'Scan this QR code with Google Authenticator or a similar app, then enter the 6-digit code.'],
    '2fa': ['Two-step verification', 'Enter the 6-digit code from your authenticator app.'],
    forgot_email: ['Reset your password', 'Enter your email and we’ll send you a code.'],
    forgot_code: ['Enter the code', `If an account exists for ${email.trim()}, a code has been sent to it.`],
    forgot_2fa: ['Two-step verification', 'Enter the code from your authenticator app to continue.'],
    forgot_set: ['Choose a new password', 'At least 8 characters, with letters, numbers and a symbol.'],
  }
  const [title, subtitle] = titles[step]

  const backToLogin = (
    <Button variant="link" size="sm" colorScheme="gray" onClick={() => goTo('login')}>
      ← Back to sign in
    </Button>
  )

  return (
    <Flex minH="100vh" bg="white">
      <BrandPanel />

      <Flex flex={{ base: 1, lg: '0 0 560px' }} align="center" justify="center" p={{ base: 6, md: 12 }} bg="#f7f9f9">
        <Box w="full" maxW="400px">
          {/* compact brand for small screens */}
          <HStack spacing={3} mb={8} display={{ base: 'flex', lg: 'none' }}>
            <Image src={`${import.meta.env.BASE_URL}Images/FLAME.png`} alt="FLAME University" boxSize="40px" objectFit="contain" />
            <Box lineHeight="1.2">
              <Text fontWeight={700}>FLAME Library Analytics</Text>
              <Text fontSize="sm" color="ink.500">
                Vivekananda Library
              </Text>
            </Box>
          </HStack>

          <Heading size="lg" mb={2}>
            {title}
          </Heading>
          <Text color="ink.500" mb={7}>
            {subtitle}
          </Text>

          <Stack spacing={5}>
            {serverDown && !notice && step === 'login' && (
              <Notice tone="server" title="The server isn’t responding right now">
                Sign-in may fail until FLAME IT brings it back. You can still try.
              </Notice>
            )}
            {notice && (
              <Notice
                tone={notice.tone}
                title={notice.title}
                action={
                  notice.tone === 'server' ? (
                    <Stack spacing={1}>
                      {notice.retry && (
                        <Button size="sm" variant="outline" colorScheme="gold" leftIcon={<Icon as={ArrowPathIcon} />} onClick={notice.retry} w="fit-content">
                          Try again
                        </Button>
                      )}
                      <Text fontSize="xs" color="ink.500">
                        {CONTACT_LINE}
                      </Text>
                    </Stack>
                  ) : step === 'login' && notice.title === 'Incorrect email or password' ? (
                    <Button variant="link" size="sm" colorScheme="brand" onClick={() => goTo('forgot_email')}>
                      Forgot password?
                    </Button>
                  ) : null
                }
              >
                {notice.message}
              </Notice>
            )}

            {step === 'login' && (
              <form onSubmit={handleLogin} noValidate>
                <Stack spacing={5}>
                  <FormControl isInvalid={!!emailError}>
                    <FormLabel htmlFor="email" fontSize="sm" fontWeight={600}>
                      Email
                    </FormLabel>
                    <Input
                      id="email"
                      size="lg"
                      type="email"
                      inputMode="email"
                      autoComplete="username"
                      placeholder="name@flame.edu.in"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value)
                        if (emailError) setEmailError('')
                      }}
                      autoFocus
                    />
                    {emailError ? (
                      <FormErrorMessage>{emailError}</FormErrorMessage>
                    ) : (
                      <FormHelperText fontSize="xs">Not case-sensitive. Extra spaces are removed.</FormHelperText>
                    )}
                  </FormControl>

                  <FormControl>
                    <Flex justify="space-between" align="baseline">
                      <FormLabel htmlFor="password" fontSize="sm" fontWeight={600}>
                        Password
                      </FormLabel>
                      <Button variant="link" size="sm" colorScheme="brand" onClick={() => goTo('forgot_email')} type="button">
                        Forgot password?
                      </Button>
                    </Flex>
                    <PasswordInput
                      id="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Your password"
                      autoComplete="current-password"
                      onCapsChange={setCapsLock}
                    />
                    {capsLock && (
                      <HStack mt={2} color="gold.700" fontSize="xs" spacing={1.5}>
                        <Icon as={ExclamationTriangleIcon} boxSize={4} />
                        <Text>Caps Lock is on</Text>
                      </HStack>
                    )}
                  </FormControl>

                  <Button type="submit" size="lg" isLoading={isLoading} loadingText="Signing in…" leftIcon={<Icon as={LockClosedIcon} boxSize={4} />}>
                    Sign in
                  </Button>
                </Stack>
              </form>
            )}

            {step === 'login' && (
              <>
                <HStack>
                  <Divider />
                  <Text fontSize="xs" color="ink.400" whiteSpace="nowrap">
                    or
                  </Text>
                  <Divider />
                </HStack>
                <Button
                  size="lg"
                  variant="outline"
                  colorScheme="gray"
                  bg="white"
                  fontWeight={500}
                  onClick={handleGoogle}
                  isDisabled={isLoading}
                  leftIcon={<Image src={`${import.meta.env.BASE_URL}Images/Google__G__logo.svg`} alt="" boxSize="18px" />}
                >
                  Sign in with Google
                </Button>
              </>
            )}

            {step === 'verify' && (
              <form onSubmit={handleVerifyCode}>
                <Stack spacing={5}>
                  <CodeInput value={code} onChange={setCode} alphanumeric />
                  <Button type="submit" size="lg" isLoading={isLoading} loadingText="Checking…" isDisabled={code.length < 6}>
                    Verify code
                  </Button>
                  <HStack justify="space-between">
                    {backToLogin}
                    <Button variant="link" size="sm" colorScheme="brand" onClick={handleResend} isDisabled={isLoading}>
                      Resend code
                    </Button>
                  </HStack>
                </Stack>
              </form>
            )}

            {(step === '2fa' || step === '2fa_setup') && (
              <form onSubmit={handleVerify2FA}>
                <Stack spacing={5}>
                  {step === '2fa_setup' && (
                    <Flex justify="center" bg="white" border="1px solid" borderColor="ink.100" borderRadius="12px" p={4}>
                      <canvas ref={qrCanvasRef} />
                    </Flex>
                  )}
                  <CodeInput value={twoFACode} onChange={setTwoFACode} />
                  <Button type="submit" size="lg" isLoading={isLoading} loadingText="Checking…" isDisabled={twoFACode.length < 6}>
                    Verify
                  </Button>
                  {backToLogin}
                </Stack>
              </form>
            )}

            {step === 'forgot_email' && (
              <form onSubmit={handleForgotSubmit} noValidate>
                <Stack spacing={5}>
                  <FormControl isInvalid={!!emailError}>
                    <FormLabel fontSize="sm" fontWeight={600}>
                      Email
                    </FormLabel>
                    <Input size="lg" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@flame.edu.in" autoFocus />
                    <FormErrorMessage>{emailError}</FormErrorMessage>
                  </FormControl>
                  <Button type="submit" size="lg" isLoading={isLoading} loadingText="Sending…">
                    Send code
                  </Button>
                  {backToLogin}
                </Stack>
              </form>
            )}

            {step === 'forgot_code' && (
              <form onSubmit={handleVerifyResetCode}>
                <Stack spacing={5}>
                  <CodeInput value={code} onChange={setCode} alphanumeric />
                  <Button type="submit" size="lg" isLoading={isLoading} loadingText="Checking…" isDisabled={code.length < 6}>
                    Verify code
                  </Button>
                  {backToLogin}
                </Stack>
              </form>
            )}

            {step === 'forgot_2fa' && (
              <form onSubmit={handleVerifyReset2FA}>
                <Stack spacing={5}>
                  <CodeInput value={twoFACode} onChange={setTwoFACode} />
                  <Button type="submit" size="lg" isLoading={isLoading} loadingText="Checking…" isDisabled={twoFACode.length < 6}>
                    Continue
                  </Button>
                  {backToLogin}
                </Stack>
              </form>
            )}

            {step === 'forgot_set' && (
              <form onSubmit={handleResetPassword}>
                <Stack spacing={5}>
                  <FormControl>
                    <FormLabel fontSize="sm" fontWeight={600}>
                      New password
                    </FormLabel>
                    <PasswordInput value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="New password" autoComplete="new-password" onCapsChange={setCapsLock} />
                    {strength && (
                      <Box mt={2}>
                        <Box h="4px" bg="ink.100" borderRadius="full" overflow="hidden">
                          <Box h="full" w={`${strength.pct}%`} bg={strength.color} transition="width .2s" />
                        </Box>
                        <Text fontSize="xs" color={strength.color} mt={1}>
                          {strength.label}
                        </Text>
                      </Box>
                    )}
                  </FormControl>
                  <Button type="submit" size="lg" isLoading={isLoading} loadingText="Saving…" isDisabled={!strength || strength.pct < 66}>
                    Update password
                  </Button>
                  {backToLogin}
                </Stack>
              </form>
            )}
          </Stack>

          <SimpleGrid mt={10} pt={6} borderTop="1px solid" borderColor="ink.100" fontSize="xs" color="ink.500" spacing={1}>
            <Text>
              Need access or stuck? Email{' '}
              <Link href="mailto:library@flame.edu.in" color="brand.600" fontWeight={600}>
                library@flame.edu.in
              </Link>{' '}
              or call 020-6790 6144.
            </Text>
          </SimpleGrid>
        </Box>
      </Flex>
    </Flex>
  )
}

export default Login
