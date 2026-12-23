import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { useTranslation } from "@/i18n";

export interface ConfirmEditRequest {
	title: string;
	description: string;
	confirmLabel: string;
	onConfirm: () => void;
}

/** Asks before an edit that moves files on disk. */
export function ConfirmEditDialog({
	request,
	onClose,
}: {
	request: ConfirmEditRequest | null;
	onClose: () => void;
}) {
	const { t } = useTranslation();
	return (
		<Dialog open={!!request} onOpenChange={(open) => !open && onClose()}>
			{request && (
				<DialogContent className="sm:max-w-md">
					<DialogHeader>
						<DialogTitle>{request.title}</DialogTitle>
						<DialogDescription>{request.description}</DialogDescription>
					</DialogHeader>
					<DialogFooter>
						<Button variant="outline" onClick={onClose} autoFocus>
							{t("common.cancel")}
						</Button>
						<Button
							onClick={() => {
								request.onConfirm();
								onClose();
							}}
						>
							{request.confirmLabel}
						</Button>
					</DialogFooter>
				</DialogContent>
			)}
		</Dialog>
	);
}

export interface NameInputRequest {
	title: string;
	description: string;
	submitLabel: string;
	/** Error message for an invalid name, null when it is valid. */
	validate?: (name: string) => string | null;
	onSubmit: (name: string) => void;
}

/** Name of a new category or tag. */
export function NameInputDialog({
	request,
	onClose,
}: {
	request: NameInputRequest | null;
	onClose: () => void;
}) {
	return (
		<Dialog open={!!request} onOpenChange={(open) => !open && onClose()}>
			{request && <NameInputContent request={request} onClose={onClose} />}
		</Dialog>
	);
}

function NameInputContent({
	request,
	onClose,
}: {
	request: NameInputRequest;
	onClose: () => void;
}) {
	const { t } = useTranslation();
	const [name, setName] = useState("");
	const trimmed = name.trim();
	const error = trimmed ? (request.validate?.(trimmed) ?? null) : null;

	const handleSubmit = (event: FormEvent) => {
		event.preventDefault();
		if (!trimmed || error) return;
		request.onSubmit(trimmed);
		onClose();
	};

	return (
		<DialogContent className="sm:max-w-md">
			<form onSubmit={handleSubmit} className="grid gap-4">
				<DialogHeader>
					<DialogTitle>{request.title}</DialogTitle>
					<DialogDescription>{request.description}</DialogDescription>
				</DialogHeader>
				<div className="grid gap-2">
					<Label htmlFor="edit-name">{t("common.name")}</Label>
					<Input
						id="edit-name"
						value={name}
						onChange={(event) => setName(event.target.value)}
						aria-invalid={!!error}
						aria-describedby={error ? "edit-name-error" : undefined}
						autoComplete="off"
						autoFocus
					/>
					{error && (
						<p id="edit-name-error" className="text-sm text-destructive">
							{error}
						</p>
					)}
				</div>
				<DialogFooter>
					<Button type="button" variant="outline" onClick={onClose}>
						{t("common.cancel")}
					</Button>
					<Button type="submit" disabled={!trimmed || !!error}>
						{request.submitLabel}
					</Button>
				</DialogFooter>
			</form>
		</DialogContent>
	);
}
