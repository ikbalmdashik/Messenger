"use client";

import { motion } from "framer-motion";
import {
  ArrowRight,
  Check,
  MessageCircle,
  MoreHorizontal,
  Paperclip,
  Phone,
  Play,
  Send,
  Sparkles,
  Users,
  Video,
  Zap,
} from "lucide-react";
import { useState } from "react";

import Link from "next/link";

import { Navbar } from "@/app/components/navbar/navbar";
import Routes from "@/app/routes/routes";
import FullScreenSpinner from "@/app/components/spinner";
import useRedirectIfSignedIn from "@/app/lib/useRedirectIfSignedIn";
import { Button } from "@radix-ui/themes";

const features = [
  {
    icon: MessageCircle,
    title: "Instant messaging",
    description:
      "Send messages instantly and stay connected with the people who matter.",
  },
  {
    icon: Users,
    title: "Groups that feel alive",
    description:
      "Create group conversations, share moments, and keep everyone together.",
  },
  {
    icon: Video,
    title: "Calls & video",
    description:
      "Jump into crystal-clear voice and video conversations whenever you want.",
  },
  {
    icon: Zap,
    title: "Fast by design",
    description:
      "A lightweight messaging experience designed to feel instant everywhere.",
  },
];

export default function MessengerLanding() {
  const [message, setMessage] = useState("");
  // Signed in -> straight to the chat page.
  const checking = useRedirectIfSignedIn();

  const isMessageEmpty = message.trim().length === 0;

  if (checking) {
    return <FullScreenSpinner />;
  }

  return (
    <div className="min-h-screen overflow-hidden">
      <Navbar />

      <main className="pt-0">
        {/* =========================================
            HERO
        ========================================= */}
        <section className="relative isolate min-h-[90dvh] flex items-center">
          {/* Background glow */}
          <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
            <div className="absolute left-1/2 top-[-180px] h-[500px] w-[700px] -translate-x-1/2 rounded-full bg-primary/20 blur-[140px] dark:bg-primary/15" />

            <div className="absolute right-[-150px] top-[250px] h-[400px] w-[400px] rounded-full bg-primary/10 blur-[130px]" />

            <div className="absolute left-[-150px] top-[500px] h-[350px] w-[350px] rounded-full bg-cyan-400/10 blur-[120px]" />
          </div>

          <div className="mx-auto max-w-7xl px-6 py-12 sm:px-8 lg:px-12">
            <div className="grid items-center gap-16 lg:grid-cols-2 lg:gap-10">
              {/* Left */}
              <motion.div
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.7, ease: "easeOut" }}
                className="max-w-2xl"
              >
                {/* Badge */}
                <motion.div
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.15, duration: 0.5 }}
                  className="mb-7 inline-flex items-center gap-2 rounded-full border border-border bg-card/70 px-4 py-2 text-sm font-medium shadow-sm backdrop-blur-md"
                >
                  <Sparkles className="h-4 w-4 text-sidebar-primary" />
                  <span>Messaging, reimagined.</span>
                </motion.div>

                {/* Heading */}
                <h1 className="text-5xl font-semibold leading-[1.05] tracking-[-0.04em] sm:text-6xl lg:text-7xl">
                  Talk to the
                  <span className="block text-sidebar-primary">
                    people you love.
                  </span>
                </h1>

                <p className="mt-7 max-w-xl text-lg leading-8 text-muted-foreground sm:text-xl">
                  A simple, fast, and beautiful way to connect with friends,
                  family, and communities — wherever they are.
                </p>

                {/* CTA */}
                <div className="mt-9 flex flex-col gap-3 sm:flex-row">
                  <Button className="group" size="3" asChild>
                    <Link href={Routes.Login}>
                      Get started
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                    </Link>
                  </Button>

                  <Button className="" size="3" variant="outline">
                    <Play className="h-4 w-4 fill-current" />
                    See how it works
                  </Button>
                </div>

                {/* Trust */}
                <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-muted-foreground">
                  <div className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-green-500" />
                    Free to use
                  </div>

                  <div className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-green-500" />
                    Private conversations
                  </div>

                  <div className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-green-500" />
                    No complicated setup
                  </div>
                </div>
              </motion.div>

              {/* Right - Messenger UI */}
              <motion.div
                initial={{ opacity: 0, x: 40 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.8, delay: 0.15, ease: "easeOut" }}
                className="relative mx-auto w-full max-w-[560px]"
              >
                {/* Main glow */}
                <div className="absolute inset-10 rounded-[40px] bg-primary/20 blur-[80px] dark:bg-primary/10" />

                {/* Main card */}
                <div className="relative overflow-hidden app-card">
                  {/* Header */}
                  <div className="flex items-center justify-between border-b border-border px-5 py-4">
                    <div className="flex items-center gap-3">
                      <div className="relative">
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                          AJ
                        </div>

                        <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-background bg-green-500" />
                      </div>

                      <div>
                        <p className="text-sm font-semibold">Alex Johnson</p>
                        <p className="text-xs text-green-500">Active now</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 text-muted-foreground">
                      <button className="rounded-lg p-2 hover:bg-muted">
                        <Phone className="h-4 w-4" />
                      </button>

                      <button className="rounded-lg p-2 hover:bg-muted">
                        <Video className="h-4 w-4" />
                      </button>

                      <button className="rounded-lg p-2 hover:bg-muted">
                        <MoreHorizontal className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Messages */}
                  <div className="space-y-5 p-5 sm:p-7">
                    <div className="flex justify-center">
                      <span className="rounded-full bg-muted px-3 py-1 text-[11px] font-medium text-muted-foreground">
                        Today
                      </span>
                    </div>

                    {/* Incoming */}
                    <div className="flex items-end gap-2">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground">
                        AJ
                      </div>

                      <div>
                        <div className="max-w-[270px] rounded-2xl rounded-bl-md bg-muted px-4 py-3 text-sm leading-6">
                          Hey! Are you free this evening? 👋
                        </div>

                        <p className="mt-1 px-1 text-[10px] text-muted-foreground">
                          7:24 PM
                        </p>
                      </div>
                    </div>

                    {/* Outgoing */}
                    <div className="flex justify-end">
                      <div className="max-w-[290px]">
                        <div className="rounded-2xl rounded-br-md bg-primary px-4 py-3 text-sm leading-6 text-primary-foreground shadow-lg shadow-primary/10">
                          Absolutely! Let's grab some coffee ☕
                        </div>

                        <div className="mt-1 flex items-center justify-end gap-1 px-1 text-[10px] text-muted-foreground">
                          7:25 PM
                          <Check className="h-3 w-3 text-sidebar-primary" />
                        </div>
                      </div>
                    </div>

                    {/* Incoming */}
                    <div className="flex items-end gap-2">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground">
                        AJ
                      </div>

                      <div className="max-w-[270px] rounded-2xl rounded-bl-md bg-muted px-4 py-3 text-sm leading-6">
                        Sounds perfect. I'll send you the location.
                      </div>
                    </div>

                    {/* Typing */}
                    <div className="flex items-center gap-2">
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground">
                        AJ
                      </div>

                      <div className="flex items-center gap-1 rounded-2xl rounded-bl-md bg-muted px-4 py-3">
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground [animation-delay:-0.3s]" />
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground [animation-delay:-0.15s]" />
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground" />
                      </div>
                    </div>
                  </div>

                  {/* Input */}
                  <div className="border-t border-border p-4">
                    <div className="flex items-center gap-2 luma-field px-3 py-2">
                      <button className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:text-foreground">
                        <Paperclip className="h-4 w-4" />
                      </button>

                      <input
                        type="text"
                        placeholder="Write a message..."
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none"
                      />
                      <button
                        className={`rounded-full p-2 duration-200 ${isMessageEmpty
                          ? "hover:bg-muted"
                          : "hover:bg-muted"
                          }`}
                      >
                        <Send
                          className={`h-4 w-4 transition-colors ${isMessageEmpty
                            ? "text-muted-foreground"
                            : "text-foreground"
                            }`}
                        />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Floating notification */}
                <motion.div
                  animate={{ y: [0, -8, 0] }}
                  transition={{
                    duration: 4,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }}
                  className="absolute -right-4 top-16 hidden app-card p-3 sm:block"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-sidebar-primary">
                      <MessageCircle className="h-4 w-4" />
                    </div>

                    <div>
                      <p className="text-xs font-semibold">New message</p>
                      <p className="mt-0.5 text-[10px] text-muted-foreground">
                        Alex sent you a message
                      </p>
                    </div>
                  </div>
                </motion.div>

                {/* Floating online card */}
                <motion.div
                  animate={{ y: [0, 8, 0] }}
                  transition={{
                    duration: 4.5,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }}
                  className="absolute -bottom-5 -left-5 hidden app-card p-3 sm:block"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex -space-x-2">
                      <div className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-background bg-pink-400 text-[8px] font-bold text-white">
                        M
                      </div>
                      <div className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-background bg-violet-400 text-[8px] font-bold text-white">
                        S
                      </div>
                      <div className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-background bg-cyan-400 text-[8px] font-bold text-white">
                        J
                      </div>
                    </div>

                    <div>
                      <p className="text-xs font-semibold">24 friends</p>
                      <p className="text-[10px] text-green-500">
                        are online now
                      </p>
                    </div>
                  </div>
                </motion.div>
              </motion.div>
            </div>
          </div>
        </section>

        {/* =========================================
            FEATURES
        ========================================= */}
        <section className="border-t border-border bg-muted/70">
          <div className="mx-auto max-w-7xl px-6 py-24 sm:px-8 lg:px-12 lg:py-28">
            <div className="mx-auto max-w-2xl text-center">
              <span className="text-sm font-semibold text-sidebar-primary">
                Everything you need
              </span>

              <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">
                More than just messages.
              </h2>

              <p className="mt-4 text-muted-foreground">
                Everything you need to stay connected, without getting in the
                way of the conversation.
              </p>
            </div>

            <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {features.map((feature, index) => {
                const Icon = feature.icon;

                return (
                  <motion.div
                    key={feature.title}
                    initial={{ opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, margin: "-80px" }}
                    transition={{
                      duration: 0.5,
                      delay: index * 0.08,
                    }}
                    className="group app-card p-6 transition-transform duration-300 hover:-translate-y-1"
                  >
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-sidebar-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                      <Icon className="h-5 w-5" />
                    </div>

                    <h3 className="mt-5 font-semibold">{feature.title}</h3>

                    <p className="mt-2 text-sm leading-6 text-muted-foreground">
                      {feature.description}
                    </p>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </section>

        {/* =========================================
            CTA
        ========================================= */}
        <section className="relative overflow-hidden">
          <div className="absolute inset-0 -z-10 bg-gradient-to-b from-background to-muted" />

          <div className="mx-auto max-w-5xl px-6 py-24 text-center sm:px-8 lg:py-32">
            <div className="relative overflow-hidden app-card px-6 py-16 sm:px-12">
              <div className="absolute left-1/2 top-[-200px] h-[400px] w-[500px] -translate-x-1/2 rounded-full bg-primary/30 blur-[100px] dark:bg-primary/20" />

              <div className="relative">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-sidebar-primary">
                  <MessageCircle className="h-7 w-7" />
                </div>

                <h2 className="mx-auto mt-7 max-w-2xl text-3xl font-semibold tracking-[-0.03em] text-foreground sm:text-4xl">
                  Your conversations are waiting.
                </h2>

                <p className="mx-auto mt-4 max-w-lg text-muted-foreground mb-6">
                  Create your account and start connecting with the people who
                  matter most.
                </p>

                <Button className="group" size={"3"} variant="soft">
                  <span className="py-2 text-md">Create account</span>
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </Button>
              </div>
            </div>
          </div>
        </section>

        {/* =========================================
            FOOTER
        ========================================= */}
        <footer className="border-t border-border">
          <div className="mx-auto flex max-w-7xl flex-col gap-4 px-6 py-8 text-sm text-muted-foreground sm:px-8 md:flex-row md:items-center md:justify-between lg:px-12">
            <div className="flex items-center gap-2 font-semibold text-foreground">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <MessageCircle className="h-4 w-4" />
              </div>

              Messenger
            </div>

            <p>
              © {new Date().getFullYear()} Messenger. All rights reserved.
            </p>

            <div className="flex gap-5">
              <a
                href="#"
                className="transition-colors hover:text-foreground"
              >
                Privacy
              </a>

              <a
                href="#"
                className="transition-colors hover:text-foreground"
              >
                Terms
              </a>
            </div>
          </div>
        </footer>
      </main>
    </div>
  );
}