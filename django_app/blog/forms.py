from django import forms
from django.contrib.auth.forms import AuthenticationForm, UserCreationForm
from django.contrib.auth.models import User
from django.core.exceptions import ValidationError
from django.core.files.uploadedfile import UploadedFile
from django.core.validators import RegexValidator
from django.db import transaction
from django.db.models import Q

from .models import Comment, Post, Profile


def email_is_registered(email, exclude_user_id=None):
    users = User.objects.filter(Q(username__iexact=email) | Q(email__iexact=email))
    if exclude_user_id is not None:
        users = users.exclude(pk=exclude_user_id)
    return users.exists()


def validate_image(image):
    if isinstance(image, UploadedFile):
        if image.size > 5 * 1024 * 1024:
            raise ValidationError("Images must be at most 5 MB.")
        if image.image.format not in {"PNG", "JPEG", "GIF"}:
            raise ValidationError("Upload a PNG, JPEG, or GIF image.")
        image.name = f"image.{image.image.format.lower()}"
    return image


class EmailAuthenticationForm(AuthenticationForm):
    username = forms.EmailField(label="Email")

    def clean_username(self):
        return self.cleaned_data["username"].strip().lower()


class RegistrationForm(UserCreationForm):
    email = forms.EmailField(max_length=150)
    name = forms.CharField(max_length=150)
    gender = forms.ChoiceField(choices=[("", "Prefer not to say"), ("male", "Male"), ("female", "Female")], required=False)
    about = forms.CharField(widget=forms.Textarea, required=False)

    class Meta:
        model = User
        fields = ("email", "name", "gender", "about", "password1", "password2")

    def clean_email(self):
        email = self.cleaned_data["email"].strip().lower()
        if email_is_registered(email):
            raise ValidationError("An account with this email already exists.")
        return email

    @transaction.atomic
    def save(self, commit=True):
        if not commit:
            raise ValueError("Registration requires saving the user and profile together.")
        user = super().save(commit=False)
        user.username = self.cleaned_data["email"]
        user.email = self.cleaned_data["email"]
        user.first_name = self.cleaned_data["name"]
        user.save()
        Profile.objects.create(user=user, gender=self.cleaned_data["gender"], about=self.cleaned_data["about"])
        return user


class PostForm(forms.ModelForm):
    class Meta:
        model = Post
        fields = ("category", "title", "content", "code", "image")

    def clean_image(self):
        return validate_image(self.cleaned_data.get("image"))


class CommentForm(forms.ModelForm):
    class Meta:
        model = Comment
        fields = ("content",)
        labels = {"content": "Your comment"}
        widgets = {"content": forms.Textarea(attrs={"rows": 3, "maxlength": 2000})}


class ContactForm(forms.Form):
    name = forms.CharField(label="Your Name", max_length=150)
    email = forms.EmailField(label="Your Email")
    subject = forms.CharField(max_length=150, validators=[
        RegexValidator(r"^[^\r\n]+$", "Enter a subject without line breaks."),
    ])
    message = forms.CharField(max_length=5000, widget=forms.Textarea(attrs={"rows": 5}))


class ProfileForm(forms.ModelForm):
    name = forms.CharField(max_length=150)
    email = forms.EmailField(max_length=150)

    class Meta:
        model = Profile
        fields = ("name", "email", "gender", "about", "image")

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["name"].initial = self.instance.user.first_name
        self.fields["email"].initial = self.instance.user.email

    def clean_email(self):
        email = self.cleaned_data["email"].strip().lower()
        if email_is_registered(email, exclude_user_id=self.instance.user_id):
            raise ValidationError("An account with this email already exists.")
        return email

    def clean_image(self):
        return validate_image(self.cleaned_data.get("image"))

    @transaction.atomic
    def save(self, commit=True):
        if not commit:
            raise ValueError("Profile changes require saving the user and profile together.")
        user = self.instance.user
        user.first_name = self.cleaned_data["name"]
        user.email = self.cleaned_data["email"]
        user.username = user.email
        user.save()
        return super().save()
